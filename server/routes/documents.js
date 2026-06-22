const router = require('express').Router();
const multer = require('multer');
const Document = require('../models/Document');
const User = require('../models/User');
const { sendDocumentNotification, sendRejectionEmail } = require('../utils/emailService');
const path = require('path');
const { Web3 } = require('web3');
const fs = require('fs');
const crypto = require('crypto');
const cloudinary = require('cloudinary').v2;
const pdfParse = require('pdf-extraction');
const Groq = require('groq-sdk');
require('dotenv').config();

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

// --- BLOCKCHAIN CONFIGURATION ---
const web3 = new Web3(process.env.BLOCKCHAIN_NODE_URL || "http://127.0.0.1:7545");
const contractAddress = process.env.CONTRACT_ADDRESS || "0x15379399919E6B896eed38831acE9A561e26edc2";
const privateKey = process.env.PRIVATE_KEY || "0xeefecec638b7becca2d374969ba0401a7d9c5a334a469145e179857a84d5b171";
const account = web3.eth.accounts.privateKeyToAccount(privateKey);
web3.eth.accounts.wallet.add(account);

// Helper to get contract instance dynamically (Bypassing require cache)
const getContract = async () => {
  try {
    // 1. Read the latest build artifact directly from disk
    const buildPath = path.join(__dirname, '../abi/ContractManager.json');
    const contractData = JSON.parse(fs.readFileSync(buildPath, 'utf8'));

    const networkId = await web3.eth.net.getId();
    const deployedNetwork = contractData.networks[networkId.toString()];

    const targetAddress = process.env.CONTRACT_ADDRESS || (deployedNetwork && deployedNetwork.address);

    if (!targetAddress) {
      console.error(`❌ Contract not found. Missing CONTRACT_ADDRESS in .env or not deployed on current network ID: ${networkId}`);
      console.log("Recorded networks in JSON:", Object.keys(contractData.networks));
      throw new Error(`Contract address not found. Please set CONTRACT_ADDRESS or deploy to network ID ${networkId}.`);
    }

    // ✅ check: Verify if the contract code exists at this address
    const code = await web3.eth.getCode(targetAddress);
    if (code === "0x" || code === "0x0" || !code) {
      console.error(`❌ No contract code at ${deployedNetwork.address}. Blockchain state was likely reset.`);
      throw new Error("Blockchain state was lost. Please redeploy with 'npx truffle migrate --network ganache'.");
    }

    console.log(`📡 Using Contract: ${targetAddress} on Network: ${networkId}`);
    return new web3.eth.Contract(contractData.abi, targetAddress);
  } catch (err) {
    console.error("❌ Failed to initialize contract:", err.message);
    throw err;
  }
};

// Multer Setup
const storage = multer.diskStorage({
  destination: function (req, file, cb) { 
    cb(null, 'uploads/') 
  },
  filename: function (req, file, cb) { cb(null, Date.now() + '-' + file.originalname) }
});
const upload = multer({ storage: storage });

// Helper: Calculate SHA-256 Hash
function calculateFileHash(filePath) {
  const fileBuffer = fs.readFileSync(filePath);
  const hashSum = crypto.createHash('sha256');
  hashSum.update(fileBuffer);
  return hashSum.digest('hex');
}

// --- 🚀 NEW AI ANALYSIS FUNCTION (GROQ) ---
const analyzeDocumentWithGroq = async (filePath) => {
  try {
    const dataBuffer = fs.readFileSync(filePath);
    const data = await pdfParse(dataBuffer);
    const extractedText = data.text.substring(0, 15000);

    const prompt = `
        You are a Senior Legal Contract AI. Analyze the following document text strictly.
        Return a JSON object with exactly two fields:
        1. "riskScore": A string, either "High", "Medium", or "Low".
        2. "analysisHtml": A formatted HTML string (NO Markdown, use <b>, <br>, <ul>, <li>) covering:
           - <b>Document Summary:</b> 2-sentence overview.
           - <b>Key Dates:</b> List start, expiry, or payment dates found.
           - <b>Risk Assessment:</b> Identify high-risk clauses (e.g., Indemnity, Termination).
           - <b>Compliance Check:</b> Is signature/jurisdiction missing?

        DOCUMENT TEXT:
        ${extractedText}
        
        RESPONSE FORMAT (JSON ONLY):
        {
            "riskScore": "High|Medium|Low",
            "analysisHtml": "<b>Document Summary:</b>..."
        }
        `;

    const completion = await groq.chat.completions.create({
      messages: [{ role: "user", content: prompt }],
      model: "llama-3.1-8b-instant",
      temperature: 0.1,
      response_format: { type: "json_object" }
    });

    return JSON.parse(completion.choices[0].message.content);

  } catch (err) {
    console.error("AI Analysis Failed:", err);
    return { riskScore: "Medium", analysisHtml: "AI Analysis Failed. Please review manually." };
  }
};

// --- 1. UPLOAD ROUTE ---
router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).send("No file uploaded");

    // ... (Owner logic)
    let finalOwner = req.body.owner;
    if (Array.isArray(finalOwner)) finalOwner = finalOwner[finalOwner.length - 1];

    const localFilePath = path.join(__dirname, '../', req.file.path);
    const fileHash = calculateFileHash(localFilePath);

    // Cloudinary & AI Logic ...
    const cloudResult = await cloudinary.uploader.upload(localFilePath, { folder: "smart-contracts", resource_type: "raw", use_filename: true, unique_filename: false });
    const aiResult = await analyzeDocumentWithGroq(localFilePath);

    const newDoc = new Document({
      fileName: req.file.originalname,
      fileUrl: cloudResult.secure_url,
      cloudPublicId: cloudResult.public_id,
      owner: finalOwner,
      documentType: req.body.documentType || "General",
      startDate: req.body.startDate || null,
      expiryDate: req.body.expiryDate || null,
      status: "Pending",
      aiSummary: aiResult.analysisHtml,
      riskScore: aiResult.riskScore,
      blockchainHash: null, // ✅ LOGIC: Null until verified on-chain

      // ✅ LOGIC: Start clean
      version: 1,
      extensionVersion: 0
    });

    await newDoc.save();

    // ✅ NEW: Notify all Approvers about the new upload
    const approvers = await User.find({ role: 'approver' });
    try {
      for (const appr of approvers) {
        await sendDocumentNotification(
          appr.email,
          `New Document Pending Vetting: ${newDoc.fileName}`,
          "📥 New Upload Notification",
          `A new document <strong>"${newDoc.fileName}"</strong> has been uploaded by <strong>${finalOwner}</strong> and is awaiting L1 Vetting.`,
          newDoc
        );
      }
    } catch (emailError) {
      console.error("⚠️ Email Notification Failed (Non-Fatal):", emailError.message);
    }

    // --- 🚀 REAL BLOCKCHAIN TRANSACTION ---
    try {
      const contract = await getContract();
      const gas = await contract.methods.addDocument(
        cloudResult.secure_url,
        fileHash,
        finalOwner
      ).estimateGas({ from: account.address });

      await contract.methods.addDocument(
        cloudResult.secure_url,
        fileHash,
        finalOwner
      ).send({ from: account.address, gas: gas });

      console.log(`✅ Document recorded on Blockchain: ${fileHash}`);

      // Now we mark it as secured in the DB
      newDoc.blockchainHash = fileHash;
      await newDoc.save();

    } catch (bcError) {
      console.error("❌ Blockchain Write Failed:", bcError.message);
      // We keep the doc in DB but blockchainHash remains null, 
      // so the UI will show "Hashing Fail/Pending" instead of "Secured".
    }

    try { fs.unlinkSync(localFilePath); } catch (e) { }
    res.status(200).json({ message: "Upload Processed", doc: newDoc });

  } catch (err) {
    console.error("Upload Route Error:", err);
    res.status(500).json({ error: err.message, stack: err.stack });
  }
});

// --- 2. UPDATE VERSION ROUTE ---
router.post('/update-version', upload.single('file'), async (req, res) => {
  try {
    const { id, startDate, expiryDate } = req.body;
    if (!req.file) return res.status(400).send("No file uploaded");

    const doc = await Document.findById(id);
    if (!doc) return res.status(404).send("Doc not found");

    const localFilePath = path.join(__dirname, '../', req.file.path);

    // A. Archive Current State
    doc.history.push({
      version: doc.version,
      extensionVersion: doc.extensionVersion,
      fileUrl: doc.fileUrl,
      rejectionReason: doc.rejectionReason || "Updated by User"
    });

    // B. Increment Version (V1 -> V2)
    doc.version = (doc.version || 1) + 1;
    // Keep extensionVersion as is

    // C. Upload New File & Run AI
    const cloudResult = await cloudinary.uploader.upload(localFilePath, { folder: "smart-contracts", resource_type: "raw", use_filename: true, unique_filename: false });
    const aiResult = await analyzeDocumentWithGroq(localFilePath);
    const fileHash = calculateFileHash(localFilePath);

    // D. Update Fields
    doc.fileName = req.file.originalname;
    doc.fileUrl = cloudResult.secure_url;
    doc.startDate = startDate;
    doc.expiryDate = expiryDate;
    doc.riskScore = aiResult.riskScore;
    doc.aiSummary = aiResult.analysisHtml;
    doc.blockchainHash = null; // ✅ Reset until on-chain confirmation

    // Reset Status
    doc.status = "Pending";
    doc.reviewStatus = "Pending";
    doc.rejectionReason = "";

    // --- 🚀 REAL BLOCKCHAIN TRANSACTION (VERSION UPDATE) ---
    try {
      const contract = await getContract();
      const gas = await contract.methods.addDocument(
        cloudResult.secure_url,
        fileHash,
        doc.owner
      ).estimateGas({ from: account.address });

      await contract.methods.addDocument(
        cloudResult.secure_url,
        fileHash,
        doc.owner
      ).send({ from: account.address, gas: gas });

      console.log(`✅ Version Update Recorded on Blockchain: ${fileHash}`);

      // Finalize BC Hash only after success
      doc.blockchainHash = fileHash;

    } catch (bcError) {
      console.error("❌ Blockchain Update Failed:", bcError.message);
    }

    await doc.save();

    // ✅ NEW: Notify all Approvers about the version update
    const approvers = await User.find({ role: 'approver' });
    for (const appr of approvers) {
      await sendDocumentNotification(
        appr.email,
        `Document Updated (New Version): ${doc.fileName}`,
        "🔄 Version Update Notification",
        `The document <strong>"${doc.fileName}"</strong> has been updated to <strong>V${doc.version}</strong> by <strong>${doc.owner}</strong> and requires re-vetting.`,
        doc
      );
    }
    try { fs.unlinkSync(localFilePath); } catch (e) { }
    res.status(200).json({ message: "Version Updated & Secured on Blockchain", doc });

  } catch (err) { res.status(500).json(err); }
});

// ---------------------------------------------------------
// 3. APPROVER ACTION ROUTE (L1)
// ---------------------------------------------------------
router.post('/review', async (req, res) => {
  try {
    const { id, status, reason, approverName } = req.body;
    const doc = await Document.findById(id);
    if (!doc) return res.status(404).send("Document not found");

    doc.status = status;

    // ✅ FIX 1: Save Approver Name regardless of Approved/Rejected
    // We want to know who rejected it too.
    doc.approver = approverName;
    doc.l1ApprovedAt = new Date();
    if (status === 'Approved') {
      doc.rejectionReason = "";
    } else {

      // (Note: Do NOT clear doc.approver here anymore)

      const previousReason = doc.history.length > 0 ? doc.history[doc.history.length - 1].rejectionReason : "";
      if (previousReason && doc.version > 1) {
        doc.rejectionReason = `${previousReason} | New: ${reason}`;
      } else {
        doc.rejectionReason = reason;
      }
    }

    // --- (Email Logic) ---
    let ownerUser = await User.findOne({ username: doc.owner });
    if (!ownerUser) ownerUser = await User.findOne({ email: doc.owner });
    if (!ownerUser) ownerUser = await User.findOne({ name: doc.owner });

    if (status === 'Rejected' || status === 'Not Approved') {
      if (ownerUser) await sendRejectionEmail(ownerUser.email, ownerUser.name, doc, doc.rejectionReason, 'L1 Approval');
    } else {
      if (ownerUser) await sendDocumentNotification(ownerUser.email, "Document Update: L1 Approved", "✅ L1 Approval Complete", `Good news! Your document <strong>"${doc.fileName}"</strong> has passed the Approver stage.`, doc);

      // ✅ NEW: Notify all Reviewers (L1 -> L2 Handoff)
      const reviewers = await User.find({ role: 'reviewer' });
      for (const rev of reviewers) {
        await sendDocumentNotification(
          rev.email,
          `Document Ready for Final Review: ${doc.fileName}`,
          "📤 L2 Handoff Notification",
          `The document <strong>"${doc.fileName}"</strong> has been approved at L1 and is now ready for your Final Review.`,
          doc
        );
      }
    }

    await doc.save();
    res.status(200).json({ message: `Document ${status} successfully`, doc });
  } catch (err) {
    console.error("Review Error:", err);
    res.status(500).json(err);
  }
});
// ---------------------------------------------------------
// 4. REVIEWER ACTION ROUTE (L2 - Final)
// ---------------------------------------------------------
router.post('/final-review', async (req, res) => {
  try {
    const { id, status, reviewerName, rejectionReason } = req.body;
    const doc = await Document.findById(id);
    if (!doc) return res.status(404).send("Document not found");

    doc.reviewStatus = status;

    // ✅ FIX 2: Ensure Reviewer Name is saved regardless of status
    doc.reviewer = reviewerName;
    doc.l2ReviewedAt = new Date();
    if (status === 'Approved') {
      doc.rejectionReason = "";
    } else {
      const previousReason = doc.history.length > 0 ? doc.history[doc.history.length - 1].rejectionReason : "";
      if (previousReason && doc.version > 1) {
        doc.rejectionReason = `${previousReason} | New: ${rejectionReason}`;
      } else {
        doc.rejectionReason = rejectionReason;
      }
    }

    // ... (Email Logic remains the same) ...
    let ownerUser = await User.findOne({ username: doc.owner });
    if (!ownerUser) ownerUser = await User.findOne({ email: doc.owner });
    if (!ownerUser) ownerUser = await User.findOne({ name: doc.owner });

    if (status === 'Not Approved' || status === 'Rejected') {
      if (ownerUser) await sendRejectionEmail(ownerUser.email, ownerUser.name, doc, doc.rejectionReason, 'L2 Final Review');
    } else {
      if (ownerUser) await sendDocumentNotification(ownerUser.email, "🎉 Document Fully Approved", "🚀 Verification Successful", `Your document <strong>"${doc.fileName}"</strong> has been fully approved. You can now download the secured version from your dashboard.`, doc);

      // --- 🚀 BLOCKCHAIN VERIFICATION SYNC ---
      try {
        const contract = await getContract();
        const gas = await contract.methods.verifyDocument(doc.fileUrl).estimateGas({ from: account.address });
        await contract.methods.verifyDocument(doc.fileUrl).send({ from: account.address, gas: gas });
        console.log(`✅ Document Verified on Blockchain: ${doc.fileName}`);
      } catch (bcError) {
        console.error("❌ Blockchain Verification Failed:", bcError);
      }
    }

    await doc.save();
    res.status(200).json({ message: `Review status updated to ${status}`, doc });

  } catch (err) { res.status(500).json(err); }
});

// GET USER'S DOCUMENTS
router.get('/my-docs', async (req, res) => {
  try {
    const username = req.query.user;
    if (!username) return res.status(400).json({ message: "User parameter missing" });
    const docs = await Document.find({ owner: username }).sort({ createdAt: -1 });
    res.status(200).json(docs);
  } catch (err) { res.status(500).json(err); }
});

router.get('/admin/all', async (req, res) => {
  try {
    const docs = await Document.find().sort({ createdAt: -1 });
    res.status(200).json(docs);
  } catch (err) { res.status(500).json(err); }
});

// DELETE DOCUMENT
router.delete('/delete/:id', async (req, res) => {
  try {
    const documentId = req.params.id;
    const doc = await Document.findById(documentId);
    if (!doc) return res.status(404).json({ message: "Document not found" });

    if (doc.cloudPublicId) {
      try { await cloudinary.uploader.destroy(doc.cloudPublicId); } catch (e) { }
    }
    await Document.findByIdAndDelete(documentId);
    res.status(200).json({ message: "Document deleted successfully" });
  } catch (err) { res.status(500).json({ message: "Server error", error: err }); }
});

// ✅ ADDED MISSING ROUTE: REQUEST EXTENSION
router.post('/extend-request', async (req, res) => {
  try {
    const { id, newDate } = req.body;
    const doc = await Document.findById(id);
    if (!doc) return res.status(404).send("Doc not found");

    doc.extensionStatus = 'Pending';
    doc.requestedNewExpiryDate = newDate;

    await doc.save();

    // ✅ NEW: Notify all Reviewers about extension request
    const reviewers = await User.find({ role: 'reviewer' });
    for (const rev of reviewers) {
      await sendDocumentNotification(
        rev.email,
        `Extension Request: ${doc.fileName}`,
        "⏳ Extension Request Pending",
        `The user <strong>${doc.owner}</strong> has requested a duration extension for <strong>"${doc.fileName}"</strong> until <strong>${new Date(newDate).toDateString()}</strong>.`,
        doc
      );
    }
    res.status(200).json({ message: "Extension request sent", doc });
  } catch (err) { res.status(500).json(err); }
});

// ✅ FIXED: EXTENSION APPROVE
router.post('/extend-approve', async (req, res) => {
  try {
    const { id, status } = req.body;
    const doc = await Document.findById(id);

    if (status === 'Approved') {
      doc.expiryDate = doc.requestedNewExpiryDate;
      doc.extensionStatus = 'Approved';

      // ✅ Increment Extension Number (E0 -> E1)
      doc.extensionVersion = (doc.extensionVersion || 0) + 1;
    } else {
      doc.extensionStatus = 'Rejected';
    }

    await doc.save();

    // ✅ NEW: Notify User about extension decision
    let ownerUser = await User.findOne({ username: doc.owner }) || await User.findOne({ email: doc.owner });
    if (ownerUser) {
      const title = status === 'Approved' ? "✅ Extension Approved" : "❌ Extension Rejected";
      const msg = status === 'Approved'
        ? `Your request to extend <strong>"${doc.fileName}"</strong> has been approved. The new expiry date is <strong>${new Date(doc.expiryDate).toDateString()}</strong>.`
        : `Your request to extend <strong>"${doc.fileName}"</strong> was unfortunately rejected by the Reviewer.`;

      await sendDocumentNotification(ownerUser.email, `Extension Decision: ${doc.fileName}`, title, msg, doc);
    }
    res.status(200).json({ message: `Extension ${status}`, doc });
  } catch (err) { res.status(500).json(err); }
});

// ✅ NEW ROUTE: VERIFY ON BLOCKCHAIN
router.post('/verify-chain', async (req, res) => {
  try {
    const { id } = req.body;
    const doc = await Document.findById(id);
    if (!doc) return res.status(404).json({ message: "Document not found" });

    if (!doc.blockchainHash) {
      return res.status(400).json({ message: "Document not on blockchain yet." });
    }

    // Call Smart Contract
    let chainData;
    try {
      const contract = await getContract();
      chainData = await contract.methods.getDocument(doc.fileUrl).call();
    } catch (error) {
      console.error("❌ Blockchain Query Failed:", error);
      if (error.message.includes("Returned values aren't valid") || error.message.includes("AbiError")) {
        return res.status(200).json({
          success: false,
          message: "Contract call failed. This usually means the blockchain was reset and the contract needs to be redeployed with 'migrate --reset'.",
          isMatch: false,
          dbHash: doc.blockchainHash
        });
      }
      throw error; // Rethrow other errors to be caught por the outer catch
    }

    // chainData structure from Solidity:
    // 0: ipfsHash (fileUrl)
    // 1: fileHash (The SHA-256 we saved)
    // 2: owner
    // 3: timestamp
    // 4: isVerified

    const chainHash = chainData[1];
    const chainIpfs = chainData[0];

    // ✅ CHECK: If record is empty (e.g., after migrate --reset)
    if (!chainIpfs || chainIpfs === "") {
      return res.status(200).json({
        success: false,
        message: "Document not found on blockchain. Local blockchain might have been reset.",
        isMatch: false,
        dbHash: doc.blockchainHash
      });
    }

    const isMatch = chainHash === doc.blockchainHash;

    res.status(200).json({
      success: true,
      isMatch: isMatch,
      chainHash: chainHash,
      dbHash: doc.blockchainHash,
      timestamp: chainData[3].toString(),
      owner: chainData[2]
    });

  } catch (err) {
    console.error("Verification Error:", err);
    res.status(500).json({ message: "Blockchain verification failed", error: err.toString() });
  }
});


// ✅ NEW ROUTE: MANUAL NUDGE
router.post('/manual-nudge', async (req, res) => {
  try {
    const { docId } = req.body;
    const doc = await Document.findById(docId);
    if (!doc) return res.status(404).json({ message: "Document not found" });

    // Find User Details to get the correct name and email
    let user = await User.findOne({ username: doc.owner }) || await User.findOne({ email: doc.owner });

    if (!user) {
      return res.status(404).json({ message: "Owner details not found" });
    }

    const userName = user.name || user.username || "User";
    const userEmail = user.email;

    await sendDocumentNotification(
      userEmail,
      `Reminder: Action Needed for document "${doc.fileName}"`,
      "🔔 Manual Nudge Reminder",
      `Hello <strong>${userName}</strong>,<br/><br/>
       An administrator has sent you a nudge regarding your document <strong>"${doc.fileName}"</strong> which is approaching its expiry date (<strong>${new Date(doc.expiryDate).toDateString()}</strong>).<br/><br/>
       Please review the document and request an extension if you need more time to maintain compliance.`,
      doc
    );

    res.status(200).json({ message: "Nudge email sent successfully!" });
  } catch (err) {
    console.error("Nudge Error:", err);
    res.status(500).json({ message: "Failed to send nudge email", error: err.toString() });
  }
});

module.exports = router;