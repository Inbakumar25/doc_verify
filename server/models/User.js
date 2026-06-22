const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  name: { type: String, required: true },
  username: { type: String, required: true, unique: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  
  // ✅ NEW: Account Status to track requests
  // Options: 'Pending' (New signup), 'Approved' (Can login), 'Rejected' (Blocked)
  accountStatus: { 
    type: String, 
    default: 'Pending', 
    enum: ['Pending', 'Approved', 'Rejected'] 
  },

  role: { type: String, default: 'user' },
  department: { type: String, required: true },
  organization: { type: String, default: "" },
  phone: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now },
  
  // For Password Reset functionality
  resetPasswordToken: { type: String },
  resetPasswordExpires: { type: Date }
});

module.exports = mongoose.model('User', UserSchema);