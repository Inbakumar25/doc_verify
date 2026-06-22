import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Login from './pages/Login';
import AdminDashboard from './pages/AdminDashboard';
import UserDashboard from './pages/UserDashboard';
import ApproverDashboard from './pages/ApproverDashboard';
import ReviewerDashboard from './pages/ReviewerDashboard';
import SigningSuccess from './pages/SigningSuccess';
import LandingPage from './pages/LandingPage';
import ChatBot from './components/ChatBot';
import ProtectedRoute from './components/ProtectedRoute';
function App() {
  return (
    <Router>
      <div className="App">
        <Routes>
          <Route path="/" element={<LandingPage />} />

          <Route path="/login" element={<Login />} />

          {/* New Routes */}
          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route path="/admin-dashboard" element={<AdminDashboard />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['user']} />}>
            <Route path="/user-dashboard" element={<UserDashboard />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['approver']} />}>
            <Route path="/approver-dashboard" element={<ApproverDashboard />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['reviewer']} />}>
            <Route path="/reviewer-dashboard" element={<ReviewerDashboard />} />
          </Route>
          <Route path="/signing-success" element={<SigningSuccess />} />
        </Routes>
        <ChatBot />
      </div>
    </Router>
  );
}

export default App;