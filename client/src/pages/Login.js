import React, { useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import './Login.css';

function Login() {
  const navigate = useNavigate();

  // --- State Management ---
  const [activeSection, setActiveSection] = useState('login'); // 'login', 'register', 'reset'
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  // Password Reset State
  const [resetStep, setResetStep] = useState(1); // 1 = Email, 2 = OTP

  // Form Data
  const [formData, setFormData] = useState({
    username: '', password: '', email: '',
    firstname: '', lastname: '',
    department: '', role: '', phone: '', organization: '',
    otp: '', newPassword: '', confirmPassword: ''
  });

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  // --- 1. LOGIN LOGIC ---
  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const res = await axios.post('/api/user/login', {
        email: formData.email || formData.username,
        password: formData.password
      });

      localStorage.setItem('token', res.data.token);
      localStorage.setItem('role', res.data.role);
      localStorage.setItem('username', formData.email || formData.username);

      const role = res.data.role;
      if (role === 'admin') navigate('/admin-dashboard');
      else if (role === 'approver') navigate('/approver-dashboard');
      else if (role === 'reviewer') navigate('/reviewer-dashboard');
      else navigate('/user-dashboard');

    } catch (err) {
      // Handle the "Account Pending" 403 error gracefully
      if (err.response && err.response.status === 403) {
        setMessage({ type: 'error', text: err.response.data.message });
      } else {
        setMessage({ type: 'error', text: err.response?.data?.message || 'Invalid Credentials' });
      }
    } finally {
      setLoading(false);
    }
  };

  // --- 2. ACCESS REQUEST (REGISTER) LOGIC ---
  // ✅ UPDATED: Removed Password Logic (Admin sends password via email)
  const handleRegister = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage({ type: '', text: '' });

    // --- VALIDATION START ---

    // 1. Department Check
    if (!formData.department) {
      setLoading(false);
      return setMessage({ type: 'error', text: 'Please select a department.' });
    }

    // --- VALIDATION END ---

    try {
      // Create the payload for the backend
      const payload = {
        name: `${formData.firstname} ${formData.lastname}`,
        email: formData.email,
        // No password sent here! Backend handles dummy password.
        role: formData.role || 'user',
        department: formData.department,
        organization: formData.organization || "",
        phone: formData.phone || ""
      };

      await axios.post('/api/user/register', payload);
      setMessage({ type: 'success', text: 'Request Sent! Please wait for Admin approval via Email.' });

      // Clear sensitive fields
      setFormData(prev => ({ ...prev, firstname: '', lastname: '', email: '', phone: '', organization: '' }));

      setTimeout(() => {
        setActiveSection('login');
        setMessage({ type: '', text: '' });
      }, 3000);

    } catch (err) {
      setMessage({ type: 'error', text: 'Request Failed: ' + (err.response?.data?.message || err.message) });
    } finally {
      setLoading(false);
    }
  };

  // --- 3. FORGOT PASSWORD LOGIC ---
  const handleSendOTP = async (e) => {
    e.preventDefault();
    if (!formData.email) return setMessage({ type: 'error', text: 'Please enter your email address.' });

    setLoading(true);
    try {
      await axios.post('/api/user/forgot-password', { email: formData.email });

      setLoading(false);
      setResetStep(2);
      setMessage({ type: 'success', text: 'OTP sent! (Check your Email/Console)' });
    } catch (err) {
      setLoading(false);
      setMessage({ type: 'error', text: err.response?.data?.error || "Error sending OTP" });
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (formData.newPassword !== formData.confirmPassword) {
        setLoading(false);
        return setMessage({ type: 'error', text: 'Passwords do not match!' });
      }

      await axios.post('/api/user/reset-password', {
        email: formData.email,
        otp: formData.otp,
        newPassword: formData.newPassword
      });

      setLoading(false);
      setMessage({ type: 'success', text: 'Password changed successfully! Redirecting...' });

      setTimeout(() => {
        setActiveSection('login');
        setResetStep(1);
        setMessage({ type: '', text: '' });
      }, 2000);

    } catch (err) {
      setLoading(false);
      setMessage({ type: 'error', text: err.response?.data?.error || "Reset failed" });
    }
  };

  // --- Render Helpers ---
  const renderMessage = () => {
    if (!message.text) return null;
    return <div className={`alert-msg alert-${message.type}`}>{message.text}</div>;
  };

  return (
    <div className="login-page-body">
      <div className="auth-wrapper">

        {/* === LOGIN SECTION === */}
        {activeSection === 'login' && (
          <div className="auth-container">
            <h2><i className="fas fa-sign-in-alt"></i> SmartContractAI</h2>
            {renderMessage()}

            <form onSubmit={handleLogin}>
              <div className="form-group">
                <label>Email / Username</label>
                <input className="form-control" name="email" placeholder="Enter email" onChange={handleChange} required />
              </div>
              <div className="form-group">
                <label>Password</label>
                <input className="form-control" type="password" name="password" placeholder="Enter password" onChange={handleChange} required />
              </div>
              <button className="btn-auth" disabled={loading}>
                {loading ? 'Authenticating...' : 'Login'}
              </button>
            </form>

            <div className="link-group">
              Don't have an account? <a href="#!" onClick={() => setActiveSection('register')}>Request Access</a>
            </div>
            <div className="link-group" style={{ marginTop: '15px' }}>
              Forgot password? <a href="#!" onClick={() => setActiveSection('reset')}>Reset Password</a>
            </div>
          </div>
        )}

        {/* === ACCESS REQUEST SECTION (UPDATED - NO PASSWORD FIELDS) === */}
        {activeSection === 'register' && (
          <div className="auth-container" style={{ maxWidth: '500px' }}>
            <h2><i className="fas fa-user-lock"></i> Request Access</h2>
            {renderMessage()}

            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '24px', textAlign: 'center', lineHeight: '1.5' }}>
              Fill in your details. The Admin will approve your request and email you a temporary password.
            </p>

            <form onSubmit={handleRegister}>
              <div className="row" style={{ display: 'flex', gap: '10px' }}>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>First Name</label>
                  <input className="form-control" name="firstname" placeholder="First Name" onChange={handleChange} required />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Last Name</label>
                  <input className="form-control" name="lastname" placeholder="Last Name" onChange={handleChange} required />
                </div>
              </div>

              <div className="form-group">
                <label>Email</label>
                <input className="form-control" type="email" name="email" placeholder="Email" onChange={handleChange} required />
              </div>

              <div className="form-group">
                <label>Department <span className="text-danger">*</span></label>
                <select className="form-control" name="department" onChange={handleChange} value={formData.department} required>
                  <option value="">Select Department</option>
                  <option value="IT">IT & Technology</option>
                  <option value="Legal">Legal</option>
                  <option value="Finance">Finance</option>
                  <option value="HR">Human Resources</option>
                  <option value="Operations">Operations</option>
                </select>
              </div>

              <div className="form-group">
                <label>Organization</label>
                <input
                  className="form-control"
                  name="organization"
                  placeholder="Enter Organization"
                  onChange={handleChange}
                />
              </div>

              <div className="form-group">
                <label>Phone Number</label>
                <input
                  className="form-control"
                  name="phone"
                  placeholder="Enter Phone Number"
                  onChange={handleChange}
                />
              </div>

              <div className="form-group">
                <label>Role</label>
                <select className="form-control" name="role" onChange={handleChange} required>
                  <option value="">Select Role</option>
                  <option value="user">User</option>
                  <option value="approver">Approver</option>
                  <option value="reviewer">Reviewer</option>
                </select>
              </div>

              {/* ❌ PASSWORD FIELDS REMOVED HERE */}

              <button className="btn-auth" disabled={loading}>
                {loading ? 'Sending Request...' : 'Send Request'}
              </button>
            </form>

            <div className="link-group">
              Already have an account? <a href="#!" onClick={() => setActiveSection('login')}>Login</a>
            </div>
          </div>
        )}

        {/* === RESET PASSWORD SECTION === */}
        {activeSection === 'reset' && (
          <div className="auth-container">
            <h2><i className="fas fa-key"></i> Reset Password</h2>
            {renderMessage()}

            {resetStep === 1 ? (
              /* Step 1: Enter Email */
              <form onSubmit={handleSendOTP}>
                <div className="form-group">
                  <label>Email Address</label>
                  <input className="form-control" name="email" placeholder="Enter your registered email" onChange={handleChange} required />
                </div>
                <button className="btn-auth" disabled={loading}>{loading ? 'Sending...' : 'Send OTP'}</button>
              </form>
            ) : (
              /* Step 2: Enter OTP & New Password */
              <form onSubmit={handleResetPassword}>
                <div className="form-group">
                  <label>Enter OTP Code</label>
                  <input className="form-control" name="otp" placeholder="Enter 4-digit code" onChange={handleChange} required />
                </div>
                <div className="form-group">
                  <label>New Password</label>
                  <input className="form-control" type="password" name="newPassword" placeholder="New Password" onChange={handleChange} required />
                </div>
                <div className="form-group">
                  <label>Confirm Password</label>
                  <input className="form-control" type="password" name="confirmPassword" placeholder="Confirm Password" onChange={handleChange} required />
                </div>
                <button className="btn-auth" disabled={loading}>{loading ? 'Resetting...' : 'Reset Password'}</button>
              </form>
            )}

            <div className="link-group">
              <a href="#!" onClick={() => { setActiveSection('login'); setResetStep(1); }}><i className="fas fa-arrow-left"></i> Back to Login</a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default Login;
