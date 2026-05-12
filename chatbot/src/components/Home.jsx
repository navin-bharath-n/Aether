import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import './Home.css'; // Make sure this imports your CSS styles

function Home() {
  const [menuOpen, setMenuOpen] = useState(false);

  const toggleMenu = () => setMenuOpen(!menuOpen);

  return (
    <div className="home-container">
      <div className="sidebar">
        <img
          className="person-icon"
          src="https://w7.pngwing.com/pngs/72/71/png-transparent-goal-setting-theory-computer-icons-goal-setting-plan-logo-business-thumbnail.png"
          alt="User"
          onClick={toggleMenu}
          title="Menu"
          role="button"
          tabIndex={0}
          onKeyPress={(e) => {
            if (e.key === 'Enter') toggleMenu();
          }}
        />

        {menuOpen && (
          <nav className="sidebar-menu">
            <Link to="/login" onClick={toggleMenu}>Login</Link>
            <Link to="/register" onClick={toggleMenu}>Register</Link>
            <Link to="/about" onClick={toggleMenu}>About</Link>
          </nav>
        )}
      </div>

      <div className="main-content">
        <div className="logo"></div>
        <h1>Aether</h1>
        <p>Welcome to the Aether Smart Emotion Recognition .</p>
      </div>
    </div>
  );
}

export default Home;
