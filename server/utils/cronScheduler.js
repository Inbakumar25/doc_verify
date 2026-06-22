const cron = require('node-cron');
const Document = require('../models/Document');
const User = require('../models/User'); // To find user emails
const { sendDocumentNotification } = require('./emailService');

const startCronJobs = () => {
  console.log("⏰ Expiration Scheduler Started...");

  // Run every day at Midnight (00:00)
  cron.schedule('0 0 * * *', async () => {
    try {
      const today = new Date();
      // Find all Approved documents that have an Expiry Date
      const docs = await Document.find({
        status: 'Approved',
        expiryDate: { $exists: true, $ne: null }
      });

      for (const doc of docs) {
        const timeDiff = new Date(doc.expiryDate) - today;
        const daysRemaining = Math.ceil(timeDiff / (1000 * 60 * 60 * 24));

        // 1. Expiration Alerts (15, 10, 5, 3, 1 days) - Refined Requirements
        const notificationIntervals = [15, 10, 5, 3, 1];
        if (notificationIntervals.includes(daysRemaining)) {
          console.log(`⚠️ Expiry Notification: ${doc.fileName} expires in ${daysRemaining} days`);

          // Find User Details
          let user = await User.findOne({ username: doc.owner }) || await User.findOne({ email: doc.owner });

          if (user) {
            const userName = user.name || user.username || "User";
            await sendDocumentNotification(
              user.email,
              `Action Required: Document "${doc.fileName}" Expiring in ${daysRemaining} Days`,
              "⏳ Expiration Notice",
              `Hello <strong>${userName}</strong>,<br/><br/>
                     This is an automated reminder that your document <strong>"${doc.fileName}"</strong> is scheduled to expire on <strong>${new Date(doc.expiryDate).toDateString()}</strong>.<br/><br/>
                     To maintain continuity and compliance, we suggest you review this contract and <strong>request a duration extension</strong> if necessary.`,
              doc
            );
          }
        }

        // 2. Start Date Alerts (Starts in 1 or 2 days) - Requirement 1
        if (doc.startDate) {
          const startDiff = new Date(doc.startDate) - today;
          const daysToStart = Math.ceil(startDiff / (1000 * 60 * 60 * 24));

          if (daysToStart === 1 || daysToStart === 2) {
            console.log(`🚀 Ready: ${doc.fileName} starts in ${daysToStart} days`);
            // You can add a specific email function here if you want
          }
        }
      }
    } catch (err) {
      console.error("Cron Job Error:", err);
    }
  });
};

module.exports = startCronJobs;