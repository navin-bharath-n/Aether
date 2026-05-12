import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

export default function Dashboard() {
  const [data, setData] = useState([]);
  const navigate = useNavigate();
  const token = localStorage.getItem('token');

  useEffect(() => {
    if (!token) return navigate('/login');
    
    const fetchAnalytics = async () => {
      try {
        const res = await axios.get('http://localhost:5000/api/analytics/mood', {
          headers: { Authorization: `Bearer ${token}` }
        });
        const formatted = res.data.map(item => ({
          date: new Date(item.date).toLocaleDateString(),
          moodScore: parseFloat(item.avg_score).toFixed(2)
        }));
        setData(formatted);
      } catch (err) {
        console.error('Failed to fetch analytics', err);
      }
    };
    fetchAnalytics();
  }, [token, navigate]);

  return (
    <div style={{ padding: '20px', maxWidth: '800px', margin: '0 auto', fontFamily: 'Arial, sans-serif' }}>
      <h1 style={{ textAlign: 'center', color: '#333' }}>Your Mood Tracking Dashboard</h1>
      <p style={{ textAlign: 'center', color: '#666', marginBottom: '30px' }}>
        Track your emotional journey with Aether. Scores above 0 indicate positive emotion, below 0 indicate negative.
      </p>
      
      <div style={{ background: '#fff', padding: '20px', borderRadius: '10px', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
        {data.length > 0 ? (
          <ResponsiveContainer width="100%" height={400}>
            <LineChart data={data} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
              <Line type="monotone" dataKey="moodScore" stroke="#8884d8" strokeWidth={3} dot={{ r: 5 }} />
              <CartesianGrid stroke="#ccc" strokeDasharray="5 5" />
              <XAxis dataKey="date" />
              <YAxis domain={[-5, 5]} />
              <Tooltip />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div style={{ textAlign: 'center', padding: '50px 0', color: '#999' }}>
            No mood data available yet. Start chatting with Aether!
          </div>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', marginTop: '30px' }}>
        <button 
          onClick={() => navigate('/Chat.jsx')} 
          style={{ background: '#4CAF50', color: '#fff', border: 'none', padding: '10px 20px', borderRadius: '5px', cursor: 'pointer', fontSize: '16px' }}
        >
          Back to Chat
        </button>
      </div>
    </div>
  );
}
