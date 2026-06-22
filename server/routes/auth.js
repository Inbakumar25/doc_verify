const router = require('express').Router();
const User = require('../models/User');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const crypto = require('crypto'); // Built-in Node module for random passwords
const { sendOtpEmail, sendTempPasswordEmail } = require('../utils/emailService');


require('dotenv').config();
// --- 📧 EMAIL CONFIGURATION ---
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER, // Reads from .env
    pass: process.env.EMAIL_PASS  // Reads from .env
  }
});
// 1. REGISTER ROUTE (Modified for Approval Workflow)
router.post("/register", async (req, res) => {
  try {
    // Check for existing user
    const existingUser = await User.findOne({ email: req.body.email });
    if (existingUser) return res.status(400).json({ message: "Email already exists" });

    const generatedUsername = req.body.username || req.body.email.split('@')[0];

    // Generate a dummy password initially (User can't login anyway until approved)
    // We satisfy the DB 'required' constraint with a random hash
    const salt = await bcrypt.genSalt(10);
    const dummyPassword = await bcrypt.hash("PENDING_ACCOUNT_" + Date.now(), salt);

    const newUser = new User({
      name: req.body.name || generatedUsername,
      username: generatedUsername,
      email: req.body.email,
      password: dummyPassword, // Placeholder password
      role: req.body.role || "user",
      department: req.body.department || "General",
      organization: req.body.organization || "",
      phone: req.body.phone || "",
      accountStatus: "Pending" // 👈 All new signups are Pending
    });

    const savedUser = await newUser.save();
    
    res.status(201).json({ 
        message: "Registration successful! Please wait for Admin approval.", 
        user: savedUser 
    });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 2. LOGIN ROUTE (Updated to block Pending users)
router.post('/login', async (req, res) => {
  try {
    const user = await User.findOne({ email: req.body.email });
    if (!user) return res.status(400).send({ message: "Email not found" });

    // 🛑 CHECK ACCOUNT STATUS
    if (user.accountStatus === 'Pending') {
        return res.status(403).send({ message: "Your account is still pending approval by the Admin." });
    }
    if (user.accountStatus === 'Rejected') {
        return res.status(403).send({ message: "Your account request was rejected." });
    }

    const validPass = await bcrypt.compare(req.body.password, user.password);
    if (!validPass) return res.status(400).send({ message: "Invalid Password" });

    const token = jwt.sign({ _id: user._id, role: user.role }, "SECRET_KEY");
    res.header('auth-token', token).send({ token: token, role: user.role, status: user.accountStatus });

  } catch (err) {
    res.status(400).send(err);
  }
});

// --- NEW ADMIN ROUTES FOR APPROVAL ---

// Get Users by Status (For the tabs: Pending, Approved, Rejected)
router.get('/users-by-status', async (req, res) => {
    try {
        const { status } = req.query; // ?status=Pending
        const users = await User.find({ accountStatus: status || 'Pending' }).sort({ createdAt: -1 });
        res.json(users);
    } catch (err) {
        res.status(500).json(err);
    }
});

// APPROVE USER (Generates Temp Password & Emails it)
router.post('/admin/approve-user', async (req, res) => {
    try {
        const { userId } = req.body;
        const user = await User.findById(userId);
        if (!user) return res.status(404).json({ message: "User not found" });

        // 1. Generate Random Temporary Password (8 chars)
        const tempPassword = crypto.randomBytes(4).toString('hex'); // e.g., "a1b2c3d4"

        // 2. Hash it
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(tempPassword, salt);

        // 3. Update User
        user.password = hashedPassword;
        user.accountStatus = 'Approved';
        await user.save();

        // 4. Send Email
        await sendTempPasswordEmail(user.email, user.name, tempPassword);

        res.status(200).json({ message: "User approved and styled email sent!" });
    } catch (err) { res.status(500).json(err); }
});

// REJECT USER
router.post('/admin/reject-user', async (req, res) => {
    try {
        const { userId } = req.body;
        const user = await User.findByIdAndUpdate(userId, { accountStatus: 'Rejected' }, { new: true });
        
        // Optional: Send Rejection Email
        const mailOptions = {
            from: 'mbarathforclg@gmail.com',
            to: user.email,
            subject: '❌ Account Access Rejected',
            text: `Hello ${user.name},\n\nYour request for account access has been rejected by the administrator.\n\nRegards,\nAdmin Team`
        };
        transporter.sendMail(mailOptions, (err, info) => {});

        res.json({ message: "User request rejected." });
    } catch (err) {
        res.status(500).json(err);
    }
});

// 5. Get All Users (Keep existing for backward compatibility)
router.get('/all-users', async (req, res) => {
  try {
    const users = await User.find();
    res.json(users);
  } catch (err) {
    res.status(500).send(err);
  }
});

// 6. Delete User
router.delete('/delete/:id', async (req, res) => {
  try {
    await User.findByIdAndDelete(req.params.id);
    res.status(200).json("User deleted");
  } catch (err) {
    res.status(500).json(err);
  }
});

// 3. FORGOT PASSWORD (Keep your existing code)
router.post('/forgot-password', async (req, res) => {
    // ... keep your existing logic here ...
    // (If you want me to rewrite this too, let me know, but it looked fine in your code)
    try {
        const { email } = req.body;
        const user = await User.findOne({ email });
        if (!user) return res.status(404).json({ error: "User not found" });

        const otp = Math.floor(1000 + Math.random() * 9000).toString();
        user.resetPasswordToken = otp;
        user.resetPasswordExpires = Date.now() + 10 * 60 * 1000;
        await user.save();

        console.log(`DEV OTP: ${otp}`);
        
        // Send OTP via Email now that we have transporter
        await sendOtpEmail(email, otp);

        res.json({ message: "Styled OTP sent" });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// 4. RESET PASSWORD (Keep your existing code)
router.post('/reset-password', async (req, res) => {
    // ... copy your existing reset-password logic here ...
    try {
        const { email, otp, newPassword } = req.body;
        const user = await User.findOne({
            email,
            resetPasswordToken: otp,
            resetPasswordExpires: { $gt: Date.now() }
        });
        if (!user) return res.status(400).json({ error: "Invalid/Expired OTP" });

        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(newPassword, salt);
        user.resetPasswordToken = undefined;
        user.resetPasswordExpires = undefined;
        await user.save();

        res.json({ message: "Password reset successful" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// ... existing routes ...

// 7. ADMIN: Create User Manually (Auto-Approved)
router.post('/create-user', async (req, res) => {
  try {
    const { username, email, password, role, department, organization } = req.body;

    // 1. Check if user exists
    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).send("Email already exists");

    // 2. Hash Password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // 3. Create User (Set Status to APPROVED)
    const newUser = new User({
      name: username, // Use username as Name since Admin modal doesn't have Name field
      username: username,
      email: email,
      password: hashedPassword,
      role: role,
      department: department,
      organization: organization,
      accountStatus: 'Approved' // ✅ IMPORTANT: Admin created users are auto-approved
    });

    await newUser.save();
    res.status(201).json({ message: "User created successfully" });

  } catch (err) {
    console.error(err);
    res.status(500).send(err.message);
  }
});



module.exports = router;