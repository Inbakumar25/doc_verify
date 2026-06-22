import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AOS from 'aos';
import 'aos/dist/aos.css'; // Import AOS styles
import './LandingPage.css'; // Import custom styles

function LandingPage() {
  const navigate = useNavigate();
  const [showScroll, setShowScroll] = useState(false);

  // Initialize AOS and Scroll Listener
  useEffect(() => {
    AOS.init({ duration: 1000, once: true });

    const checkScrollTop = () => {
      if (!showScroll && window.pageYOffset > 300) {
        setShowScroll(true);
      } else if (showScroll && window.pageYOffset <= 300) {
        setShowScroll(false);
      }
    };

    window.addEventListener('scroll', checkScrollTop);
    return () => window.removeEventListener('scroll', checkScrollTop);
  }, [showScroll]);

  const scrollTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="landing-body">
      {/* HEADER */}
      <header className="header">
        <div style={{ maxWidth: '1200px', margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 20px' }}>
          <a className="navbar-brand" href="/#">
            <i className="fas fa-cube" style={{ color: '#4f46e5', fontSize: '1.8rem' }}></i>
            <span>SmartContract<span style={{ color: '#4f46e5' }}>AI</span></span>
          </a>

          <nav>
            <ul className="navbar-nav" style={{ display: 'flex', gap: '20px' }}>
              <li><a className="nav-link" href="#about">About</a></li>
              <li><a className="nav-link" href="#features">Features</a></li>
              <li><a className="nav-link" href="#workflow">Workflow</a></li>
            </ul>
          </nav>

          <button onClick={() => navigate('/login')} className="btn-landing btn-primary-landing">
            Login / SignUp
          </button>
        </div>
      </header>

      <main>
        {/* HERO SECTION */}
        <section className="hero-section">
          <div className="hero-content" data-aos="fade-up">
            <h1 className="display-4">Secure. Intelligent. Immutable.</h1>
            <p className="lead">The next generation of Contract Lifecycle Management. Powered by <strong>Ethereum Blockchain</strong> for security and <strong>AI</strong> for intelligent risk assessment and chatbot.</p>
            <div style={{ display: 'flex', gap: '15px', justifyContent: 'center' }}>
              <a href="#features" className="btn-landing btn-primary-landing">Explore Features</a>
              <a href="#workflow" className="btn-landing btn-secondary-landing">How It Works</a>
            </div>
          </div>
        </section>

        {/* ABOUT SECTION */}
        <section id="about">
          <div className="container" style={{ textAlign: 'center' }} data-aos="fade-up">
            <h2 className="section-title">About the Platform</h2>
            <p className="section-subtitle">
              Traditional contract management is slow and risky. We combine the MERN stack with <strong>Blockchain Technology</strong> to create a tamper-proof record of every agreement, while our <strong>AI Engine</strong> reads documents to flag risks automatically.
            </p>
          </div>
        </section>

        {/* FEATURES SECTION */}
        <section id="features">
          <div className="container">
            <div style={{ textAlign: 'center' }} data-aos="fade-up">
              <h2 className="section-title">Why SmartContract AI?</h2>
              <p className="section-subtitle">Cutting-edge technology meets enterprise-grade security.</p>
            </div>

            <div className="features-grid">
              <div className="feature-card" data-aos="fade-up" data-aos-delay="100">
                <i className="fas fa-shield-alt feature-icon"></i>
                <h5>Blockchain Security</h5>
                <p>Every uploaded contract is hashed and stored on the Ethereum Blockchain, ensuring data is immutable and tamper-proof.</p>
              </div>
              <div className="feature-card" data-aos="fade-up" data-aos-delay="200">
                <i className="fas fa-brain feature-icon"></i>
                <h5>AI Risk Analysis</h5>
                <p>Our integrated Python AI scans PDFs instantly to detect high-risk clauses (e.g., penalties, termination) and assigns a Risk Score.</p>
              </div>
              <div className="feature-card" data-aos="fade-up" data-aos-delay="300">
                <i className="fas fa-user-check feature-icon"></i>
                <h5>Multi-Level Approval</h5>
                <p>A secure 2-stage verification process involving Approvers and Reviewers ensures 100% compliance before finalization.</p>
              </div>
              <div className="feature-card" data-aos="fade-up" data-aos-delay="400">
                <i className="fas fa-chart-pie feature-icon"></i>
                <h5>Smart Analytics</h5>
                <p>Visual dashboards for Admins to track approval rates, pending reviews, and system usage in real-time.</p>
              </div>
              <div className="feature-card" data-aos="fade-up" data-aos-delay="500">
                <i className="fas fa-file-contract feature-icon"></i>
                <h5>Centralized Repo</h5>
                <p>A MERN-powered document repository that keeps your files organized, searchable, and safe.</p>
              </div>
              <div className="feature-card" data-aos="fade-up" data-aos-delay="600">
                <i className="fas fa-lock feature-icon"></i>
                <h5>Role-Based Access</h5>
                <p>Strict access controls ensure that only authorized personnel (Users, Approvers, Admins) can perform specific actions.</p>
              </div>
            </div>
          </div>
        </section>

        {/* WORKFLOW SECTION */}
        <section id="workflow">
          <div className="container">
            <div style={{ textAlign: 'center' }} data-aos="fade-up">
              <h2 className="section-title">Our Smart Workflow</h2>
              <p className="section-subtitle">From upload to blockchain validation in 5 simple steps.</p>
            </div>

            <div className="workflow-row">
              <div className="workflow-item" data-aos="fade-up" data-aos-delay="100">
                <div className="workflow-icon-wrapper"><i className="fas fa-upload"></i></div>
                <h5>1. Upload</h5>
                <p>User uploads a PDF contract to the secure user dashboard.</p>
              </div>
              <div className="workflow-item" data-aos="fade-up" data-aos-delay="200">
                <div className="workflow-icon-wrapper"><i className="fas fa-robot"></i></div>
                <h5>2. AI Analysis</h5>
                <p>System auto-scans text to calculate a Risk Score (Low/High).</p>
              </div>
              <div className="workflow-item" data-aos="fade-up" data-aos-delay="300">
                <div className="workflow-icon-wrapper"><i className="fas fa-link"></i></div>
                <h5>3. Hashing</h5>
                <p>A unique digital fingerprint is generated and sent to the Blockchain.</p>
              </div>
              <div className="workflow-item" data-aos="fade-up" data-aos-delay="400">
                <div className="workflow-icon-wrapper"><i className="fas fa-user-tie"></i></div>
                <h5>4. Approval</h5>
                <p>Approver reviews the AI Score and approves/rejects the doc.</p>
              </div>
              <div className="workflow-item" data-aos="fade-up" data-aos-delay="500">
                <div className="workflow-icon-wrapper"><i className="fas fa-check-circle"></i></div>
                <h5>5. Finalize</h5>
                <p>Reviewer conducts final check and the contract is locked.</p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '0 20px' }}>
          <div className="footer-grid">
            <div className="footer-brand">
              <a className="navbar-brand" href="/#" style={{ marginBottom: '20px', display: 'inline-block' }}>
                <i className="fas fa-cube" style={{ color: '#4f46e5', fontSize: '1.8rem' }}></i>
                <span style={{ color: 'white' }}>SmartContract<span style={{ color: '#4f46e5' }}>AI</span></span>
              </a>
              <p style={{ color: '#94a3b8', fontSize: '0.9rem', lineHeight: '1.6' }}>
                The most secure and transparent way to manage your smart contracts with AI-driven insights.
              </p>
              <div className="social-links">
                <a href="/#"><i className="fab fa-twitter"></i></a>
                <a href="/#"><i className="fab fa-linkedin"></i></a>
                <a href="/#"><i className="fab fa-github"></i></a>
              </div>
            </div>

            <div className="footer-links">
              <h6>Platform</h6>
              <a href="#about">About Us</a>
              <a href="#features">Features</a>
              <a href="#workflow">Workflow</a>
            </div>

            <div className="footer-links">
              <h6>Support</h6>
              <a href="/#">Help Center</a>
              <a href="/#">Privacy Policy</a>
              <a href="/#">Terms of Service</a>
            </div>

            <div className="footer-links">
              <h6>Contact</h6>
              <p><i className="fas fa-envelope"></i> support@scmai.com</p>
              <p><i className="fas fa-phone"></i> +1 (555) 000-SCM</p>
            </div>
          </div>
          <div className="footer-bottom">
            <p>&copy; 2025 SmartContract AI. All rights reserved.</p>
          </div>
        </div>
      </footer>

      {showScroll && (
        <div className="back-to-top" onClick={scrollTop}>
          <i className="fas fa-arrow-up"></i>
        </div>
      )}
    </div>
  );
}

export default LandingPage;

