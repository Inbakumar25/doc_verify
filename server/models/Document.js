const mongoose = require('mongoose');

const DocumentSchema = new mongoose.Schema({
  fileName: { type: String, required: true },
  fileUrl: { type: String, required: true },
  cloudPublicId: { type: String },
  owner: { type: String, required: true },
  
  documentType: { type: String, default: "General" }, 
  department: { type: String }, 

  status: { type: String, default: "Pending" }, 
  reviewStatus: { type: String, default: "Pending" }, 
  
  // ✅ UPDATED: Added Approver Name Field
  approver: { type: String, default: "" }, 
  reviewer: { type: String, default: "" },
  
  rejectionReason: { type: String, default: "" },

  version: { type: Number, default: 1 }, 
  extensionVersion: { type: Number, default: 0 }, 
  
  history: [{
      version: Number,
      extensionVersion: Number,
      fileUrl: String,
      rejectionReason: String,
      archivedAt: { type: Date, default: Date.now }
  }],

  startDate: { type: Date }, 
  expiryDate: { type: Date }, 
  
  extensionStatus: { 
    type: String, 
    enum: ['None', 'Pending', 'Approved', 'Rejected'], 
    default: 'None' 
  },
  requestedNewExpiryDate: { type: Date }, 
  
  lastAlertSent: { type: Date }, 

  riskScore: { type: String, default: "Pending" },
  aiSummary: { type: String, default: "" },
  blockchainHash: { type: String, default: "" },
  l1ApprovedAt: { type: Date },
  l2ReviewedAt: { type: Date },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Document', DocumentSchema);