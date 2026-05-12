require('dotenv').config();
const express = require('express');
const mysql = require('mysql2');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const cors = require('cors');
const bodyParser = require('body-parser');
const Sentiment = require('sentiment');
const axios = require('axios');
const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const cron = require('node-cron');
const { OAuth2Client } = require('google-auth-library');
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
const port = process.env.PORT || 5000;

// ✅ MySQL connection
const db = mysql.createConnection({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
});
db.connect(err => {
  if (err) console.error('❌ MySQL connection error:', err);
  else console.log('✅ MySQL connected');
});

const sentiment = new Sentiment();

// ✅ JWT Auth Middleware
function auth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: 'No Token Provided' });

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Invalid Token' });
  }
}

// ✅ Register
app.post('/api/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password are required' });
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const sql = 'INSERT INTO users (username, password) VALUES (?, ?)';
    db.query(sql, [username, hashedPassword], (err) => {
      if (err) {
        if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Username already exists' });
        return res.status(500).json({ error: err.message });
      }
      res.json({ message: 'User registered successfully' });
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ✅ Login
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password are required' });
  try {
    const sql = 'SELECT * FROM users WHERE username = ?';
    const [results] = await db.promise().query(sql, [username]);
    if (results.length === 0) return res.status(401).json({ error: 'Invalid credentials' });

    const user = results[0];
    // Support both hashed and legacy plaintext passwords
    let isMatch = false;
    if (user.password && user.password.startsWith('$2')) {
      isMatch = await bcrypt.compare(password, user.password);
    } else {
      isMatch = (password === user.password);
    }
    if (!isMatch) return res.status(401).json({ error: 'Invalid credentials' });
    const token = jwt.sign({ id: user.id, username: user.username }, process.env.JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, username: user.username });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ✅ Google OAuth Login
app.post('/api/google-auth', async (req, res) => {
  const { credential } = req.body;
  if (!credential) return res.status(400).json({ error: 'Google credential is required' });

  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    const { sub: googleId, email, name, picture } = payload;

    // Check if user with this email exists
    db.query('SELECT * FROM users WHERE email = ?', [email], (err, results) => {
      if (err) return res.status(500).json({ error: err.message });

      if (results.length > 0) {
        // Existing user — sign and return JWT
        const user = results[0];
        const token = jwt.sign({ id: user.id, username: user.username }, process.env.JWT_SECRET, { expiresIn: '7d' });
        return res.json({ token, username: user.username });
      }

      // New user — create account
      const username = name || email.split('@')[0];
      const sql = 'INSERT INTO users (username, email, google_id, avatar) VALUES (?, ?, ?, ?)';
      db.query(sql, [username, email, googleId, picture], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        const token = jwt.sign({ id: result.insertId, username }, process.env.JWT_SECRET, { expiresIn: '7d' });
        res.json({ token, username });
      });
    });
  } catch (err) {
    console.error('❌ Google OAuth error:', err);
    res.status(401).json({ error: 'Invalid Google token' });
  }
});

// ✅ Chat with AI + Save Each Chat as PDF
app.post('/api/chat', auth, async (req, res) => {
  const { message } = req.body;
  if (!message) return res.status(400).json({ error: 'Message is required' });

    try {
      // 🧠 Fetch Context: Core Memories (High emotion) + Recent History (Last 5)
      const coreMemoriesSql = `
        SELECT user_message, bot_response 
        FROM chat_history 
        WHERE user_id = ? AND (emotion_score > 2 OR emotion_score < -2)
        ORDER BY created_at DESC 
        LIMIT 3
      `;
      const historySql = `
        SELECT user_message, bot_response 
        FROM chat_history 
        WHERE user_id = ? 
        ORDER BY created_at DESC 
        LIMIT 5
      `;
      
      db.query(coreMemoriesSql, [req.user.id], (err, coreMemories) => {
        if (err) return res.status(500).json({ error: err.message });
        
        db.query(historySql, [req.user.id], async (err, history) => {
          if (err) return res.status(500).json({ error: err.message });

          // 🧠 Evaluate Sentiment Early to use in Prompt
          const emotionScore = sentiment.analyze(message).score;
          let emotionLabel = 'neutral';
          if (emotionScore > 2) emotionLabel = 'excited';
          else if (emotionScore > 0) emotionLabel = 'happy';
          else if (emotionScore < -2) emotionLabel = 'angry';
          else if (emotionScore < 0) emotionLabel = 'sad';

          // 🔁 Build prompt with long-term memory & current emotion
          let prompt = `You are Aether, a highly empathetic conversational AI companion.\n`;
          prompt += `The user is currently feeling ${emotionLabel} based on their input.\n`;
          
          if (emotionLabel === 'sad' || emotionLabel === 'angry') {
            prompt += `INSTRUCTION: The user is upset. Your response MUST be deeply comforting, supportive, and try to calm them down or make them feel better. Show high empathy.\n\n`;
          } else if (emotionLabel === 'excited' || emotionLabel === 'happy') {
            prompt += `INSTRUCTION: The user is in a good mood. Match their energy, be positive, and celebrate with them.\n\n`;
          } else {
            prompt += `INSTRUCTION: Respond naturally and helpfully.\n\n`;
          }

          if (coreMemories && coreMemories.length > 0) {
            prompt += `[LONG-TERM CORE MEMORIES: Keep these in mind if relevant]\n`;
            coreMemories.forEach(row => {
              prompt += `Past Event - User said: ${row.user_message}\n`;
            });
            prompt += `[END CORE MEMORIES]\n\n`;
          }

          history.reverse().forEach(row => {
            prompt += `User: ${row.user_message}\nAI: ${row.bot_response}\n`;
          });
          prompt += `User: ${message}\nAI:`;

      // 🧠 Call Ollama LLaMA 3
      const response = await axios.post('http://localhost:11434/api/generate', {
        model: 'llama3',
        prompt: prompt,
        stream: false
      });

      const botReply = response.data.response;
      const timestamp = new Date();

      // 📝 Save to database
      const updateSql = `UPDATE users SET last_message = ?, last_reply = ?, last_emotion = ? WHERE id = ?`;
      db.query(updateSql, [message, botReply, emotionScore, req.user.id], (err) => {
        if (err) return res.status(500).json({ error: err.message });

        const insertSql = `
          INSERT INTO chat_history (user_id, user_message, bot_response, emotion_score, created_at)
          VALUES (?, ?, ?, ?, ?)
        `;
        db.query(insertSql, [req.user.id, message, botReply, emotionScore, timestamp], (err) => {
          if (err) console.error('Error inserting chat history:', err);
        });

        // ✅ Create folder if it doesn't exist
        const userFolder = path.join(__dirname, 'pdfs', String(req.user.id));
        if (!fs.existsSync(userFolder)) fs.mkdirSync(userFolder, { recursive: true });

        // ✅ Save this conversation as a PDF
        const fileName = `chat-${Date.now()}.pdf`;
        const filePath = path.join(userFolder, fileName);
        const doc = new PDFDocument();
        const writeStream = fs.createWriteStream(filePath);
        doc.pipe(writeStream);

        doc.fontSize(16).text('Single Chat Session', { align: 'center' });
        doc.moveDown();
        doc.fontSize(12);
        doc.text(`Timestamp: ${timestamp}`);
        doc.text(`User: ${message}`);
        doc.text(`Bot: ${botReply}`);
        doc.text(`Emotion Score: ${emotionScore}`);
        doc.end();

        writeStream.on('finish', () => {
          console.log(`✅ Saved chat to PDF: ${filePath}`);
        });

        res.json({ reply: botReply, emotion: emotionScore, pdfName: fileName });
      });
    });
    });
  } catch (error) {
    console.error('❌ Ollama error:', error);
    res.status(500).json({ error: 'Failed to get AI response' });
  }
});

// ✅ Download individual chat PDF
app.get('/api/chat/pdf/:pdfName', auth, (req, res) => {
  const userFolder = path.join(__dirname, 'pdfs', String(req.user.id));
  const filePath = path.join(userFolder, req.params.pdfName);
  if (fs.existsSync(filePath)) {
    res.download(filePath);
  } else {
    res.status(404).json({ error: 'PDF not found' });
  }
});

// ✅ Get paginated chat history
app.get('/api/chats', auth, (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const offset = (page - 1) * limit;

  const sql = `
    SELECT user_message, bot_response, emotion_score, created_at
    FROM chat_history
    WHERE user_id = ?
    ORDER BY created_at ASC
    LIMIT ? OFFSET ?
  `;
  db.query(sql, [req.user.id, limit, offset], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });

    const formatted = results.map(row => ({
      message: row.user_message,
      reply: row.bot_response,
      emotion: row.emotion_score,
      timestamp: row.created_at
    }));
    res.json(formatted);
  });
});

// ✅ Export full chat history to one PDF
app.get('/api/export/pdf', auth, (req, res) => {
  const sql = `SELECT user_message, bot_response, emotion_score, created_at FROM chat_history WHERE user_id = ?`;
  db.query(sql, [req.user.id], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });

    const doc = new PDFDocument();
    const filePath = `chat-history-${req.user.id}.pdf`;
    const writeStream = fs.createWriteStream(filePath);
    doc.pipe(writeStream);

    doc.fontSize(18).text('Chat History', { align: 'center' });
    doc.moveDown();

    results.forEach(row => {
      doc
        .fontSize(12)
        .fillColor('black')
        .text(`User: ${row.user_message}`)
        .text(`Bot: ${row.bot_response}`)
        .text(`Emotion Score: ${row.emotion_score}`)
        .text(`Time: ${row.created_at}`)
        .moveDown();
    });

    doc.end();

    writeStream.on('finish', () => {
      res.download(filePath, () => {
        fs.unlinkSync(filePath); // delete after send
      });
    });
  });
});

app.get('/api/analytics/mood', auth, (req, res) => {
  const sql = `
    SELECT DATE(created_at) as date, AVG(emotion_score) as avg_score
    FROM chat_history
    WHERE user_id = ?
    GROUP BY DATE(created_at)
    ORDER BY date ASC
  `;
  db.query(sql, [req.user.id], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(results);
  });
});

// ✅ BACKGROUND JOB: Proactive check-ins
// Runs every hour to check if users need emotional support
cron.schedule('0 * * * *', () => {
  console.log('⏰ Running Proactive Emotional Check-ins...');
  const checkInSql = `
    SELECT id, username, last_emotion 
    FROM users 
    WHERE last_emotion < 0 AND last_message IS NOT NULL 
    AND id NOT IN (
      SELECT user_id FROM chat_history 
      WHERE user_message = '[Proactive Check-in]' 
      AND created_at > DATE_SUB(NOW(), INTERVAL 1 DAY)
    )
  `;
  db.query(checkInSql, (err, users) => {
    if (err) return console.error(err);
    users.forEach(user => {
      const checkInMessage = `Hi ${user.username}, I noticed you were feeling a bit down during our last chat. Just checking in on you. Remember that I'm always here if you want to talk it out. 💙`;
      const insertSql = `
        INSERT INTO chat_history (user_id, user_message, bot_response, emotion_score, created_at)
        VALUES (?, ?, ?, ?, ?)
      `;
      // User message is flagged so we know not to double-send in the same day
      db.query(insertSql, [user.id, '[Proactive Check-in]', checkInMessage, 0, new Date()], (err) => {
        if (!err) console.log(`💙 Sent proactive check-in to ${user.username}`);
      });
    });
  });
});

// ✅ Global JSON error handler — prevents Express 5 from returning HTML on errors
app.use((err, req, res, next) => {
  console.error('❌ Server error:', err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

// ✅ Start server
app.listen(port, () => {
  console.log(`🚀 Server running at http://localhost:${port}`);
});
