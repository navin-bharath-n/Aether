import React from 'react';
import './About.css';

function About() {
  return (
    <div className="about-container">
      <div className="about-card">
        <div className="logo-placeholder"></div>
        <h1>About Aether</h1>
        <p>
          <strong>Aether</strong> is an intelligent AI chatbot designed to engage in natural, meaningful, and emotionally aware conversations.
          Powered by advanced language models and emotion detection algorithms, Aether offers users a personalized and responsive chatting experience.
        </p>
        <p>
          Our goal is to assist users not just with tasks and queries, but also to support mental well-being through emotionally conscious interactions.
          Whether you're looking for information, companionship, or just a chat, Aether is here to listen and respond thoughtfully.
        </p>
        <p>
          Built using modern AI technologies like LLaMA 3, sentiment analysis, and real-time data processing, Aether adapts to your needs and evolves with your conversations.
        </p>
        <p>
          Join us on a journey to the future of human-AI interaction — calm, smart, and truly personal.
        </p>
      </div>
    </div>
  );
}

export default About;
