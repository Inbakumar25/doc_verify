const router = require('express').Router();
const Groq = require('groq-sdk');
const Document = require('../models/Document');
const User = require('../models/User');
require('dotenv').config();

const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY
});

// --- SMART CONTEXT FETCHING ---
// This function gets the *exact* real-time numbers from your DB based on who is asking.
const getLiveContext = async (role, userName) => {
    try {
        const today = new Date();
        const next30Days = new Date();
        next30Days.setDate(today.getDate() + 30);

        // 1. Determine Scope (User sees only their own docs; Admin/Staff see all)
        // If role is 'user', we filter by { owner: userName }
        const docFilter = role === 'user' ? { owner: userName } : {};

        // --- DOCUMENT QUERIES ---
        const totalDocs = await Document.countDocuments(docFilter);

        const expiringSoon = await Document.countDocuments({
            ...docFilter,
            expiryDate: { $gte: today, $lte: next30Days }
        });

        const alreadyExpired = await Document.countDocuments({
            ...docFilter,
            expiryDate: { $lt: today }
        });

        // Specific Workflow Stats (Global for Approver/Reviewer, Personal for User)
        const pendingL1 = await Document.countDocuments({ ...docFilter, status: 'Pending' });
        const pendingL2 = await Document.countDocuments({ ...docFilter, status: 'Approved', reviewStatus: 'Pending' });
        const rejectedDocs = await Document.countDocuments({
            ...docFilter,
            $or: [{ status: 'Rejected' }, { reviewStatus: 'Not Approved' }]
        });
        const extensionRequests = await Document.countDocuments({ ...docFilter, extensionStatus: 'Pending' });

        // --- USER QUERIES (Admin Only) ---
        // Only fetch user stats if the role is Admin to save performance/privacy
        let userStatsContext = "";
        if (role === 'admin') {
            const totalUsers = await User.countDocuments();
            const pendingUsers = await User.countDocuments({ status: 'Pending' }); // Adjust field if needed
            const approvedUsers = await User.countDocuments({ status: 'Approved' });
            const rejectedUsers = await User.countDocuments({ status: 'Rejected' });

            userStatsContext = `
            [SYSTEM USER STATISTICS]:
            - Total Users: ${totalUsers}
            - Pending Access Requests: ${pendingUsers}
            - Active/Approved Users: ${approvedUsers}
            - Rejected Access Requests: ${rejectedUsers}
            `;
        }

        // --- ASSEMBLE THE TRUTH BLOCK ---
        return `
        [REAL-TIME DATABASE DATA for ${userName} (${role})]:
        
        * DOCUMENT STATS:
        - Total Documents: ${totalDocs}
        - Currently Pending Approver (L1): ${pendingL1}
        - Currently Pending Reviewer (L2): ${pendingL2}
        - Rejected Documents: ${rejectedDocs}
        - Expiring in Next 30 Days: ${expiringSoon}
        - Already Expired: ${alreadyExpired}
        - Pending Extension Requests: ${extensionRequests}

        ${userStatsContext}
        
        (INSTRUCTION: Use these EXACT numbers. Do not guess. If the count is 0, say "None" or "0".)
        `;

    } catch (err) {
        console.error("Context Fetch Error:", err);
        return "[System Error fetching data]";
    }
};

// --- SYSTEM PROMPT BUILDER ---
const getSystemPrompt = (role, userName, liveContext) => {
    const basePrompt = `You are the AI Assistant for the 'Smart Contract Lifecycle Management (CLM)' system. 
    You are speaking to ${userName}, who is a ${role}. 
    
    ${liveContext} <-- THIS IS THE ABSOLUTE TRUTH.

    Keep answers concise, professional, and directly answer the question using the data provided above.`;

    const roleSpecifics = {
        'user': `
            Your Focus: Helping users manage their own contracts.
            Key Knowledge:
            - If they ask about status, check the "Pending L1/L2" counts.
            - "E1", "E2" means Extension Version.
            - They can only request extensions if the doc is fully approved.
        `,
        'approver': `
            Your Focus: L1 Risk Assessment.
            Key Knowledge:
            - You are the first gatekeeper.
            - Your main job is clearing the "Pending Approver (L1)" queue.
            - Check for Urgency (Red/Yellow badges in dashboard).
        `,
        'reviewer': `
            Your Focus: L2 Final Review & Signing.
            Key Knowledge:
            - You handle "Pending Reviewer (L2)" docs.
            - You specifically handle "Pending Extension Requests".
            - You perform digital signing via DocuSign.
        `,
        'admin': `
            Your Focus: User Management & System Oversight.
            Key Knowledge:
            - You are responsible for the "System User Statistics" provided above.
            - You can delete documents or users if needed.
            - If asked "How many rejected users?", use the specific number from the stats.
        `,
        'guest': `
            Your Focus: Public Introduction & Workflow Education.
            Key Knowledge:
            - You are helping visitors understand how SmartContract AI works.
            - Focus on the 5 steps: Upload, AI Analysis, Blockchain Hashing, Approver (L1), and Reviewer (L2/Signing).
            - Always encourage them to "Login or SignUp" to experience the platform.
        `
    };

    return basePrompt + (roleSpecifics[role] || roleSpecifics['user']);
};

// --- CHAT ENDPOINT ---
router.post('/', async (req, res) => {
    try {
        const { message, role, userName, isGuest } = req.body;

        if (!message) return res.status(400).json({ error: "Message required" });

        // 1. Get Live Data (Smart Fetching)
        // ✅ SECRECY: If it's a guest, we pass an empty/restricted context
        let liveContext = "";
        if (isGuest) {
            liveContext = `
            [GUEST MODE]: 
            - User is NOT logged in. 
            - DO NOT provide any numbers about total documents, users, or system stats.
            - ONLY explain the general CLM workflow (Upload -> AI Analysis -> Blockchain Hashing -> L1 Approval -> L2 Final Review).
            `;
        } else {
            liveContext = await getLiveContext(role, userName);
        }

        // 2. Build Prompt
        // ✅ CLARITY: If guest, we use a generic role
        const finalRole = isGuest ? 'guest' : (role || 'user');
        const finalName = isGuest ? 'Visitor' : (userName || 'User');

        let systemInstruction = getSystemPrompt(finalRole, finalName, liveContext);

        // Additional guardrail for guests
        if (isGuest) {
            systemInstruction += "\nIMPORTANT: You are currently talking to a public visitor. NEVER mention specific counts of documents or users. If asked for stats, politely explain that such data is only available to logged-in authorized personnel.";
        }

        // 3. Call Groq API
        const chatCompletion = await groq.chat.completions.create({
            messages: [
                { role: "system", content: systemInstruction },
                { role: "user", content: message }
            ],
            // ✅ USING THE SUPPORTED MODEL
            model: "llama-3.3-70b-versatile",
            temperature: 0.1, // Low temp = High Factuality
            max_tokens: 300,
        });

        const reply = chatCompletion.choices[0]?.message?.content || "I couldn't process that.";

        res.json({ reply });

    } catch (error) {
        console.error("Groq Chat Error:", error);
        // Fallback for decommissioning or limits
        if (error.status === 400 || error.code === 'model_decommissioned') {
            res.status(500).json({ error: "AI Model Update Required. Please contact Admin." });
        } else {
            res.status(500).json({ error: "AI Service Interrupted" });
        }
    }
});

module.exports = router;