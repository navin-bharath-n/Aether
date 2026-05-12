import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import './chat.css';
import ReactMarkdown from 'react-markdown';

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

export default function Chat() {
  const [message, setMessage] = useState('');
  const [chatHistory, setChatHistory] = useState([]);
  const [currentSession, setCurrentSession] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const navigate = useNavigate();
  const chatHistoryRef = useRef(null);
  const token = localStorage.getItem('token');

  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [selectedLang, setSelectedLang] = useState('en-US');
  const [availableVoices, setAvailableVoices] = useState([]);
  const [selectedVoiceName, setSelectedVoiceName] = useState('');

  const emotionEmojis = {
    happy: '😊', sad: '😢', neutral: '😐', angry: '😠', excited: '🤩',
    confused: '😕', thankful: '🙏', apologetic: '😔', surprised: '😮',
    frustrated: '😤', fear: '😨', disgust: '🤢', unknown: '❓', error: '❌',
    'Detecting...': '⏳'
  };

  const recognitionRef = useRef(null);

  const mapEmotionScoreToLabel = score => {
    if (score > 2) return 'excited';
    if (score > 0) return 'happy';
    if (score === 0) return 'neutral';
    if (score < -2) return 'angry';
    if (score < 0) return 'sad';
    return 'unknown';
  };

  useEffect(() => {
    const loadVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      setAvailableVoices(voices);
    };
    if ('onvoiceschanged' in window.speechSynthesis)
      window.speechSynthesis.onvoiceschanged = loadVoices;
    loadVoices();
  }, []);

  useEffect(() => {
    if (!SpeechRecognition) return;
    const rec = new SpeechRecognition();
    rec.lang = selectedLang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onresult = e => {
      setMessage(e.results[0][0].transcript);
      sendMessage(e.results[0][0].transcript);
    };

    recognitionRef.current = rec;
  }, [selectedLang]);

  useEffect(() => {
    if (!token) return navigate('/login');
    fetchHistory();
  }, [token, navigate]);

  useEffect(() => {
    if (chatHistoryRef.current)
      chatHistoryRef.current.scrollTop = chatHistoryRef.current.scrollHeight;
  }, [currentSession]);

  const fetchHistory = async () => {
    try {
      const res = await axios.get('http://localhost:5000/api/chats', {
        headers: { Authorization: `Bearer ${token}` }
      });
      setChatHistory(res.data.map(c => ({
        ...c, emotion: mapEmotionScoreToLabel(c.emotion)
      })));
    } catch {
      setError('Error fetching history.');
    }
  };

  const sendMessage = async (textArg) => {
    const text = textArg ?? message;
    if (!text.trim()) return setError('Message cannot be empty.');
    setError('');
    setLoading(true);
    setMessage('');

    const id = Date.now();
    setCurrentSession(prev => [...prev, {
      id, sender: 'user', message: text,
      emotion: 'Detecting...', reply: '', timestamp: new Date().toISOString()
    }]);

    try {
      const res = await axios.post('http://localhost:5000/api/chat', { message: text }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const reply = res.data.reply;
      const pdfName = res.data.pdfName;

      setCurrentSession(prev => {
        const u = [...prev];
        const idx = u.findLastIndex(m => m.id === id);
        if (idx !== -1) {
          u[idx].emotion = mapEmotionScoreToLabel(res.data.emotion);
          u[idx].reply = reply;
          u[idx].pdfName = pdfName;
        }
        return u;
      });

      if (voiceEnabled) {
        const utt = new SpeechSynthesisUtterance(reply);
        utt.lang = selectedLang;
        if (selectedVoiceName) {
          const v = availableVoices.find(x => x.name === selectedVoiceName);
          if (v) utt.voice = v;
        }

        // Adjust voice (pitch and rate) interactively based on emotion
        const emotionLabel = mapEmotionScoreToLabel(res.data.emotion);
        if (emotionLabel === 'sad') {
          utt.pitch = 0.8;
          utt.rate = 0.8; // Match comforting, calming tone
        } else if (emotionLabel === 'angry') {
          utt.pitch = 0.9;
          utt.rate = 0.85; // Calm, steady tone
        } else if (emotionLabel === 'excited') {
          utt.pitch = 1.3;
          utt.rate = 1.1; // Upbeat and fast
        } else if (emotionLabel === 'happy') {
          utt.pitch = 1.1;
          utt.rate = 1.05; // Cheerful
        } else {
          utt.pitch = 1.0;
          utt.rate = 1.0; // Neutral
        }

        window.speechSynthesis.speak(utt);
      }

      fetchHistory();
    } catch {
      setError('Error sending message.');
    } finally {
      setLoading(false);
    }
  };

  const startVoiceInput = () => {
    if (!recognitionRef.current)
      return alert('Speech recognition not supported.');
    recognitionRef.current.start();
  };

  const filteredChats = chatHistory.filter(c =>
    c.message.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.reply.toLowerCase().includes(searchTerm.toLowerCase()) ||
    new Date(c.timestamp).toLocaleString().includes(searchTerm)
  );

  const truncate = text =>
    text.split(' ').slice(0, 10).join(' ') + (text.split(' ').length > 10 ? '...' : '');

  const handleRightClick = (e, item) => {
    e.preventDefault();
    if (!item.pdfName) return;
    const confirmDownload = window.confirm("Download this conversation as PDF?");
    if (confirmDownload) {
      window.open(`http://localhost:5000/api/chat/pdf/${item.pdfName}`, '_blank');
    }
  };

  return (
    <div className="chat-container">
      <div className="chat-box">
        <h2 className="chat-title">Chat with Aether</h2>
        {error && <div className="error-banner">{error}</div>}
        <div className="chat-messages" ref={chatHistoryRef}>
          {currentSession.map(c => (
            <div key={c.id} className="message-block" onContextMenu={e => handleRightClick(e, c)}>
              <div className="message-user">
                <span>You:</span> <ReactMarkdown>{c.message}</ReactMarkdown>
                <span className="emotion-icon">{emotionEmojis[c.emotion]}</span>
              </div>
              <div className="message-ai">
                <span>AI:</span> <ReactMarkdown>{c.reply}</ReactMarkdown>
              </div>
              <div className="right-click-prompt">(Right-click to download as PDF)</div>
            </div>
          ))}
          {loading && <p>⏳ Thinking...</p>}
        </div>
        <div className="chat-input-container">
          <textarea
            value={message}
            onChange={e => setMessage(e.target.value)}
            placeholder="Type your message..."
            rows={2}
            onKeyPress={e => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), sendMessage())}
            className="chat-input"
          />
          <button onClick={sendMessage} disabled={loading || !message.trim()} className="send-button">Send</button>
          <button onClick={startVoiceInput} className="voice-button">🎤</button>
        </div>
        <div className="voice-settings-sidebar">
          <label>
            Voice Reply:
            <input type="checkbox" checked={voiceEnabled} onChange={() => setVoiceEnabled(v => !v)} />
          </label>
          <label>
            Language:
            <select value={selectedLang} onChange={e => setSelectedLang(e.target.value)}>
              <option value="en-US">English</option>
              <option value="ta-IN">Tamil</option>
              <option value="hi-IN">Hindi</option>
            </select>
          </label>
          <label>
            Voice Type:
            <select value={selectedVoiceName} onChange={e => setSelectedVoiceName(e.target.value)}>
              <option value="">Auto</option>
              {availableVoices
                .filter(v => v.lang === selectedLang)
                .map((v, i) => <option key={i} value={v.name}>{v.name}</option>)}
            </select>
          </label>
        </div>
      </div>

      <div className="chat-sidebar">
        <button 
          onClick={() => navigate('/dashboard')} 
          style={{ width: '90%', margin: '10px auto', display: 'block', padding: '10px', background: '#2196F3', color: 'white', border: 'none', borderRadius: '5px', cursor: 'pointer' }}>
          📊 View Mood Dashboard
        </button>
        <div className="history-toggle" onClick={() => setShowHistory(h => !h)}>👤 History {showHistory ? '▲' : '▼'}</div>
        {showHistory && (
          <div className="history-wrapper">
            <input className="history-search" placeholder="Search..." onChange={e => setSearchTerm(e.target.value)} />
            <div className="chat-history-list scrollable-history">
              {filteredChats.map((c, i) => (
                <div key={i} className="history-entry" onClick={() => setCurrentSession([{
                  id: Date.now(), sender: 'user', message: c.message,
                  emotion: c.emotion, reply: c.reply, timestamp: c.timestamp, pdfName: c.pdfName
                }])}>
                  <div><strong>You:</strong> {truncate(c.message)} {emotionEmojis[c.emotion]}</div>
                  <div><strong>AI:</strong> {truncate(c.reply)}</div>
                  <div className="timestamp-small">{new Date(c.timestamp).toLocaleString()}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
