// const router = require('express').Router();
// const docusign = require('docusign-esign');
// const axios = require('axios');
// const fs = require('fs');
// const path = require('path');
// const cloudinary = require('cloudinary').v2; 
// const Document = require('../models/Document'); 

// // 1. Cloudinary Configuration
// cloudinary.config({
//     cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
//     api_key: process.env.CLOUDINARY_API_KEY,
//     api_secret: process.env.CLOUDINARY_API_SECRET
// });

// // 2. Load the RSA Private Key
// // Ensure this path is correct relative to this file
// const rsaKey = fs.readFileSync(path.join(__dirname, '../private.key'));

// // --- Helper Functions ---

// // Get DocuSign Token via JWT (Auto-Login)
// async function getAccessToken() {
//     const dsApiClient = new docusign.ApiClient();
//     dsApiClient.setBasePath('https://demo.docusign.net/restapi');
//     const results = await dsApiClient.requestJWTUserToken(
//         process.env.DOCUSIGN_INTEGRATION_KEY,
//         process.env.DOCUSIGN_USER_ID,
//         ['signature', 'impersonation'],
//         rsaKey,
//         3600
//     );
//     return results.body.access_token;
// }

// // ✅ FIXED: Download PDF from URL OR Local Path as Base64
// async function fetchPdfBase64(pdfUrl) {
//     // Case 1: If it is a Web URL (starts with http or https)
//     if (pdfUrl.startsWith('http') || pdfUrl.startsWith('https')) {
//         console.log("Fetching PDF from URL:", pdfUrl);
//         const response = await axios.get(pdfUrl, { responseType: 'arraybuffer' });
//         return Buffer.from(response.data).toString('base64');
//     } 
//     // Case 2: If it is a Local File Path (uploads/filename.pdf)
//     else {
//         console.log("Reading PDF from Local System:", pdfUrl);
//         try {
//             // Resolve path: Go up one level (..) from 'routes' to root, then find file
//             const filePath = path.join(__dirname, '../', pdfUrl);

//             if (!fs.existsSync(filePath)) {
//                 throw new Error(`File not found at path: ${filePath}`);
//             }

//             // Read file directly as base64
//             const fileData = fs.readFileSync(filePath, { encoding: 'base64' });
//             return fileData;
//         } catch (err) {
//             console.error("Error reading local file:", err);
//             throw err;
//         }
//     }
// }

// // Upload Buffer to Cloudinary
// const uploadToCloudinary = (buffer) => {
//     return new Promise((resolve, reject) => {
//         const uploadStream = cloudinary.uploader.upload_stream(
//             { resource_type: 'raw', format: 'pdf' },
//             (error, result) => {
//                 if (error) reject(error);
//                 else resolve(result);
//             }
//         );
//         uploadStream.end(buffer);
//     });
// };

// // --- Routes ---

// // ROUTE 1: Start Signing Session
// router.post('/sign', async (req, res) => {
//     try {
//         const { signerName, signerEmail, pdfUrl, docId } = req.body;
//         const ACCOUNT_ID = process.env.DOCUSIGN_API_ACCOUNT_ID;

//         // 1. Get Token
//         const accessToken = await getAccessToken();

//         // 2. Init API
//         let dsApiClient = new docusign.ApiClient();
//         dsApiClient.setBasePath('https://demo.docusign.net/restapi');
//         dsApiClient.addDefaultHeader('Authorization', 'Bearer ' + accessToken);
//         let envelopesApi = new docusign.EnvelopesApi(dsApiClient);

//         // 3. Prepare PDF (Using the Fixed Function)
//         const pdfBase64 = await fetchPdfBase64(pdfUrl);

//         let doc = new docusign.Document();
//         doc.documentBase64 = pdfBase64;
//         doc.name = "Smart Contract Review";
//         doc.fileExtension = "pdf";
//         doc.documentId = "1";

//         // 4. Create Signer
//         let signer = new docusign.Signer();
//         signer.email = signerEmail;
//         signer.name = signerName;
//         signer.recipientId = "1";
//         signer.clientUserId = "1001"; // Embedded Signing

//         // 5. Create Envelope
//         let recipients = new docusign.Recipients();
//         recipients.signers = [signer];
//         let envDef = new docusign.EnvelopeDefinition();
//         envDef.emailSubject = "Please sign this document";
//         envDef.documents = [doc];
//         envDef.recipients = recipients;
//         envDef.status = "sent";

//         // 6. Send to DocuSign
//         let results = await envelopesApi.createEnvelope(ACCOUNT_ID, { envelopeDefinition: envDef });
//         const envelopeId = results.envelopeId;

//         // 7. Generate Signing URL
//         let viewRequest = new docusign.RecipientViewRequest();
//         // Ensure this URL matches your frontend route
//         viewRequest.returnUrl = `http://localhost:3000/reviewer-dashboard?event=signing_complete&docId=${docId}&envId=${envelopeId}`;
//         viewRequest.authenticationMethod = "none";
//         viewRequest.email = signerEmail;
//         viewRequest.userName = signerName;
//         viewRequest.clientUserId = "1001";

//         let viewResults = await envelopesApi.createRecipientView(ACCOUNT_ID, envelopeId, { recipientViewRequest: viewRequest });

//         res.status(200).json({ url: viewResults.url });

//     } catch (error) {
//         console.error("DocuSign Sign Error:", error);
//         res.status(500).json({ message: "Failed to create signing session", error: error.message });
//     }
// });

// // ROUTE 2: Complete Signing
// router.post('/complete', async (req, res) => {
//   try {
//     const { docId, envelopeId } = req.body;

//     // 1. Find the Document
//     const doc = await Document.findById(docId);
//     if (!doc) return res.status(404).send("Document not found");

//     // ---------------------------------------------------------
//     // TODO: FETCH SIGNED DOC FROM DOCUSIGN & UPLOAD TO CLOUDINARY
//     // (Ideally, you should fetch the completed PDF here using envelopesApi.getDocument)
//     // For now, we update the status and timestamp.
//     // ---------------------------------------------------------

//     // 2. ✅ UPDATE STATUS & ADD TIMESTAMP
//     doc.reviewStatus = 'Approved';
//     doc.reviewer = "Chief Reviewer (Signed via DocuSign)";

//     // ✅ ADDED: This ensures the date appears in your dashboards
//     doc.l2ReviewedAt = new Date(); 

//     await doc.save();

//     res.status(200).json({ message: "Signing Complete", doc });

//   } catch (error) {
//     console.error(error);
//     res.status(500).send("Error completing signing");
//   }
// });

// module.exports = router;


const router = require('express').Router();
const docusign = require('docusign-esign');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const cloudinary = require('cloudinary').v2;
const Document = require('../models/Document');
const User = require('../models/User'); // ✅ Moved to top
const { sendDocumentNotification } = require('../utils/emailService'); // ✅ Moved to top
const { Web3 } = require('web3');
const crypto = require('crypto');

// 1. Cloudinary Configuration
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

// 2. Load the RSA Private Key
const rsaKey = fs.readFileSync(path.join(__dirname, '../private.key'));

// --- BLOCKCHAIN CONFIGURATION ---
const web3 = new Web3(process.env.BLOCKCHAIN_NODE_URL || "http://127.0.0.1:9545");
const privateKey = process.env.BLOCKCHAIN_PRIVATE_KEY || "0xeefecec638b7becca2d374969ba0401a7d9c5a334a469145e179857a84d5b171";
const account = web3.eth.accounts.privateKeyToAccount(privateKey);
web3.eth.accounts.wallet.add(account);

// Helper to get contract instance dynamically (Bypassing require cache)
const getContract = async () => {
    try {
        const buildPath = path.join(__dirname, '../../blockchain/build/contracts/ContractManager.json');
        const contractData = JSON.parse(fs.readFileSync(buildPath, 'utf8'));
        const networkId = await web3.eth.net.getId();
        const deployedNetwork = contractData.networks[networkId.toString()];
        if (!deployedNetwork) throw new Error(`Contract not found for network ID ${networkId}`);
        return new web3.eth.Contract(contractData.abi, deployedNetwork.address);
    } catch (err) {
        console.error("❌ Failed to initialize contract in DocuSign route:", err.message);
        throw err;
    }
};

// Helper: Calculate SHA-256 Hash of a Buffer
function calculateBufferHash(buffer) {
    const hashSum = crypto.createHash('sha256');
    hashSum.update(buffer);
    return hashSum.digest('hex');
}

// --- Helper Functions ---

// Get DocuSign Token via JWT
async function getAccessToken() {
    const dsApiClient = new docusign.ApiClient();
    dsApiClient.setBasePath('https://demo.docusign.net/restapi');
    const results = await dsApiClient.requestJWTUserToken(
        process.env.DOCUSIGN_INTEGRATION_KEY,
        process.env.DOCUSIGN_USER_ID,
        ['signature', 'impersonation'],
        rsaKey,
        3600
    );
    return results.body.access_token;
}

// Download PDF (Web or Local)
async function fetchPdfBase64(pdfUrl) {
    if (pdfUrl.startsWith('http') || pdfUrl.startsWith('https')) {
        const response = await axios.get(pdfUrl, { responseType: 'arraybuffer' });
        return Buffer.from(response.data).toString('base64');
    } else {
        const filePath = path.join(__dirname, '../', pdfUrl);
        if (!fs.existsSync(filePath)) throw new Error(`File not found: ${filePath}`);
        return fs.readFileSync(filePath, { encoding: 'base64' });
    }
}

// Upload Buffer to Cloudinary
const uploadToCloudinary = (buffer) => {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            { resource_type: 'raw', format: 'pdf' }, // Force PDF format
            (error, result) => {
                if (error) reject(error);
                else resolve(result);
            }
        );
        uploadStream.end(buffer);
    });
};

// --- Routes ---

// ROUTE 1: Start Signing Session
router.post('/sign', async (req, res) => {
    try {
        const { signerName, signerEmail, pdfUrl, docId } = req.body;
        const ACCOUNT_ID = process.env.DOCUSIGN_API_ACCOUNT_ID;

        const accessToken = await getAccessToken();
        let dsApiClient = new docusign.ApiClient();
        dsApiClient.setBasePath('https://demo.docusign.net/restapi');
        dsApiClient.addDefaultHeader('Authorization', 'Bearer ' + accessToken);
        let envelopesApi = new docusign.EnvelopesApi(dsApiClient);

        const pdfBase64 = await fetchPdfBase64(pdfUrl);

        let doc = new docusign.Document();
        doc.documentBase64 = pdfBase64;
        doc.name = "Smart Contract Review";
        doc.fileExtension = "pdf";
        doc.documentId = "1";

        let signer = new docusign.Signer();
        signer.email = signerEmail;
        signer.name = signerName;
        signer.recipientId = "1";
        signer.clientUserId = "1001";

        let recipients = new docusign.Recipients();
        recipients.signers = [signer];
        let envDef = new docusign.EnvelopeDefinition();
        envDef.emailSubject = "Please sign this document";
        envDef.documents = [doc];
        envDef.recipients = recipients;
        envDef.status = "sent";

        let results = await envelopesApi.createEnvelope(ACCOUNT_ID, { envelopeDefinition: envDef });
        const envelopeId = results.envelopeId;

        let viewRequest = new docusign.RecipientViewRequest();
        const frontendUrl = req.headers.origin || process.env.FRONTEND_URL || 'http://localhost:3000';
        viewRequest.returnUrl = `${frontendUrl}/reviewer-dashboard?event=signing_complete&docId=${docId}&envId=${envelopeId}`;
        viewRequest.authenticationMethod = "none";
        viewRequest.email = signerEmail;
        viewRequest.userName = signerName;
        viewRequest.clientUserId = "1001";

        let viewResults = await envelopesApi.createRecipientView(ACCOUNT_ID, envelopeId, { recipientViewRequest: viewRequest });

        res.status(200).json({ url: viewResults.url });

    } catch (error) {
        console.error("DocuSign Sign Error:", error);
        res.status(500).json({ message: "Failed to create signing session", error: error.message });
    }
});

// ROUTE 2: Complete Signing (Now fetches the Signed Doc!)
router.post('/complete', async (req, res) => {
    console.log("🔵 /complete route hit. Processing...");
    try {
        const { docId, envelopeId, reviewerName } = req.body;
        console.log("PARAMS:", { docId, envelopeId });

        // 1. Find the Document
        const doc = await Document.findById(docId);
        if (!doc) {
            console.error("❌ Document not found in DB");
            return res.status(404).send("Document not found");
        }

        // 2. DocuSign Setup to Download Signed PDF
        const ACCOUNT_ID = process.env.DOCUSIGN_API_ACCOUNT_ID;
        const accessToken = await getAccessToken();

        let dsApiClient = new docusign.ApiClient();
        dsApiClient.setBasePath('https://demo.docusign.net/restapi');
        dsApiClient.addDefaultHeader('Authorization', 'Bearer ' + accessToken);
        let envelopesApi = new docusign.EnvelopesApi(dsApiClient);

        console.log("📥 Fetching Signed PDF from DocuSign...");

        // 'combined' gets the document + certification
        const pdfBytes = await envelopesApi.getDocument(ACCOUNT_ID, envelopeId, 'combined');
        const pdfBuffer = Buffer.from(pdfBytes, 'binary');

        console.log("☁️  Uploading Signed PDF to Cloudinary...");
        const cloudResult = await uploadToCloudinary(pdfBuffer);
        console.log("✅ Upload Success:", cloudResult.secure_url);

        // 3. Update Database
        doc.fileUrl = cloudResult.secure_url; // 👈 Replaces old file with Signed file
        doc.reviewStatus = 'Approved';
        doc.reviewer = reviewerName || "Reviewer (DocuSign)";
        doc.l2ReviewedAt = new Date(); // 👈 Timestamp

        // --- 🚀 BLOCKCHAIN SYNC (New Version) ---
        try {
            const signedHash = calculateBufferHash(pdfBuffer);
            console.log(`🔗 Syncing Signed Document to Blockchain. Hash: ${signedHash}`);

            const contract = await getContract();

            // 1. Add the new version (New URL + New Hash)
            const addGas = await contract.methods.addDocument(
                cloudResult.secure_url,
                signedHash,
                doc.owner
            ).estimateGas({ from: account.address });

            await contract.methods.addDocument(
                cloudResult.secure_url,
                signedHash,
                doc.owner
            ).send({ from: account.address, gas: addGas });

            // 2. Verify it on-chain
            const verifyGas = await contract.methods.verifyDocument(cloudResult.secure_url).estimateGas({ from: account.address });
            await contract.methods.verifyDocument(cloudResult.secure_url).send({ from: account.address, gas: verifyGas });

            console.log("✅ Signed Document recorded and verified on Blockchain.");
            doc.blockchainHash = signedHash; // Update DB with the new hash too
        } catch (bcError) {
            console.error("❌ Blockchain Sync Failed during Signing:", bcError);
        }

        await doc.save();
        console.log("💾 Database Updated Successfully.");

        // ✅ FIXED: Unified user lookup logic (matches documents.js)
        let ownerUser = await User.findOne({ username: doc.owner });
        if (!ownerUser) ownerUser = await User.findOne({ email: doc.owner });
        if (!ownerUser) ownerUser = await User.findOne({ name: doc.owner });

        if (ownerUser) {
            console.log(`📧 Sending success email to: ${ownerUser.email}`);
            await sendDocumentNotification(
                ownerUser.email,
                "🎉 Document Fully Approved & Signed",
                "🚀 Final Verification Complete",
                `Great news! Your document <strong>"${doc.fileName}"</strong> has been fully reviewed, signed, and secured on the blockchain. You can now download the official signed version from your dashboard.`,
                doc
            );
        } else {
            console.warn(`⚠️ Could not find owner user for email notification: ${doc.owner}`);
        }

        res.status(200).json({ message: "Signing Complete & File Updated", doc });

    } catch (error) {
        console.error("❌ Error completing signing:", error);
        res.status(500).send("Error completing signing");
    }
});

module.exports = router;