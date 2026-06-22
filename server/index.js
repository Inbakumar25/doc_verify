const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');

// Create uploads directory if it doesn't exist (crucial for Render)
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir);
    console.log('✅ Created uploads directory');
}

// Import Routes
const docRoute = require('./routes/documents');
const authRoute = require('./routes/auth');
const docusignRoute = require('./routes/docusign'); // ✅ Clean Import
const startCronJobs = require('./utils/cronScheduler');
const chatRoute = require('./routes/chat');

dotenv.config();
const app = express();

// Middlewares
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Route Middlewares
app.use('/api/docusign', docusignRoute); // ✅ Register DocuSign
app.use('/api/chat', chatRoute);
app.use('/api/user', authRoute);
app.use('/api/documents', docRoute);
startCronJobs();
// Database Connection
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected Successfully!"))
  .catch((err) => console.log(err));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));