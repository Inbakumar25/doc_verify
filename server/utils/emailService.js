const nodemailer = require('nodemailer');
const { Resend } = require('resend');
require('dotenv').config();

// 1. Setup Resend (Prioritized for Cloud/Render)
const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

// 2. Setup Nodemailer (Fallback for local dev)
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 5000
});

// Helper: Determine "From" address
const getFromAddress = () => {
    // If using Resend without a verified domain, we must use onboarding@resend.dev
    if (process.env.RESEND_API_KEY) return 'onboarding@resend.dev';
    return process.env.EMAIL_USER;
};

// --- 🎨 SHARED EMAIL STYLES ---
const getHtmlTemplate = (title, bodyContent, footerText = "Smart Contract Lifecycle Manager") => {
    return `
    <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #f9f9f9; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
        <div style="background-color: #4a67f0; padding: 20px; text-align: center; border-radius: 8px 8px 0 0;">
            <h2 style="color: white; margin: 0; font-size: 24px;">${title}</h2>
        </div>
        
        <div style="background-color: white; padding: 30px; border-radius: 0 0 8px 8px; color: #333; line-height: 1.6;">
            ${bodyContent}
        </div>

        <div style="text-align: center; padding-top: 20px; font-size: 12px; color: #888;">
            <p>&copy; ${new Date().getFullYear()} ${footerText}. All rights reserved.</p>
            <p>This is an automated message. Please do not reply.</p>
        </div>
    </div>
    `;
};

// --- 📧 EXPORTED FUNCTIONS ---

// 1. Send OTP (Modified for Style)
const sendOtpEmail = async (email, otp) => {
    const html = getHtmlTemplate(
        "🔐 Password Reset Request",
        `<p>Hello,</p>
         <p>You requested a password reset. Use the code below to proceed:</p>
         <div style="text-align: center; margin: 30px 0;">
            <span style="font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #4a67f0; background: #eef2ff; padding: 10px 20px; border-radius: 5px;">${otp}</span>
         </div>
         <p>This code expires in 10 minutes.</p>`
    );
    try {
        if (resend) {
            await resend.emails.send({ from: getFromAddress(), to: email, subject: 'Your OTP Code', html });
        } else {
            await transporter.sendMail({ from: getFromAddress(), to: email, subject: 'Your OTP Code', html });
        }
    } catch (e) { console.error("❌ Email Service (sendOtpEmail) Error:", e); }
};

// 2. Send Temp Password (Modified for Style)
const sendTempPasswordEmail = async (email, name, tempPass) => {
    const html = getHtmlTemplate(
        "✅ Account Approved",
        `<p>Hello <strong>${name}</strong>,</p>
         <p>Great news! Your account access has been approved by the Administrator.</p>
         <div style="background-color: #f0fdf4; border-left: 4px solid #22c55e; padding: 15px; margin: 20px 0;">
            <p style="margin: 0;"><strong>Username/Email:</strong> ${email}</p>
            <p style="margin: 10px 0 0 0;"><strong>Temporary Password:</strong> <code style="background: #fff; padding: 2px 5px; border-radius: 3px; font-size: 16px;">${tempPass}</code></p>
         </div>
         <p>Please login immediately and change your password.</p>`
    );
    try {
        if (resend) {
            await resend.emails.send({ from: getFromAddress(), to: email, subject: 'Welcome! Your Login Details', html });
        } else {
            await transporter.sendMail({ from: getFromAddress(), to: email, subject: 'Welcome! Your Login Details', html });
        }
    } catch (e) { console.error("❌ Email Service (sendTempPasswordEmail) Error:", e); }
};

// 3. Document Notification (Generic Helper)
const sendDocumentNotification = async (toEmail, subject, title, message, docDetails) => {
    const detailsHtml = `
    <table style="width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 14px;">
        <tr style="background-color: #f3f4f6;">
            <td style="padding: 10px; border: 1px solid #ddd;"><strong>Document Name</strong></td>
            <td style="padding: 10px; border: 1px solid #ddd;">${docDetails.fileName}</td>
        </tr>
        <tr>
            <td style="padding: 10px; border: 1px solid #ddd;"><strong>Uploaded By</strong></td>
            <td style="padding: 10px; border: 1px solid #ddd;">${docDetails.owner}</td>
        </tr>
        <tr style="background-color: #f3f4f6;">
            <td style="padding: 10px; border: 1px solid #ddd;"><strong>Department</strong></td>
            <td style="padding: 10px; border: 1px solid #ddd;">${docDetails.department || 'General'}</td>
        </tr>
    </table>`;

    const html = getHtmlTemplate(title, `<p>${message}</p>${detailsHtml}`);
    try {
        if (resend) {
            await resend.emails.send({ from: getFromAddress(), to: toEmail, subject, html });
        } else {
            await transporter.sendMail({ from: getFromAddress(), to: toEmail, subject, html });
        }
    } catch (e) { console.error("❌ Email Service (sendDocumentNotification) Error:", e); }
};

// 4. Rejection Email (Special Red Style)
const sendRejectionEmail = async (toEmail, name, doc, reason, stage) => {
    const detailsHtml = `
    <table style="width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 14px;">
        <tr style="background-color: #f3f4f6;">
            <td style="padding: 10px; border: 1px solid #ddd;"><strong>Document Name</strong></td>
            <td style="padding: 10px; border: 1px solid #ddd;">${doc.fileName}</td>
        </tr>
        <tr>
            <td style="padding: 10px; border: 1px solid #ddd;"><strong>Type</strong></td>
            <td style="padding: 10px; border: 1px solid #ddd;">${doc.documentType || 'General'}</td>
        </tr>
        <tr style="background-color: #f3f4f6;">
            <td style="padding: 10px; border: 1px solid #ddd;"><strong>Rejection Stage</strong></td>
            <td style="padding: 10px; border: 1px solid #ddd;">${stage}</td>
        </tr>
    </table>`;

    const html = getHtmlTemplate(
        "⚠️ Document Action Required",
        `<p>Hello ${name},</p>
         <p>Your document <strong>"${doc.fileName}"</strong> was <span style="color: #dc2626; font-weight: bold;">REJECTED</span> at the <strong>${stage}</strong> stage.</p>
         <div style="background-color: #fef2f2; border-left: 4px solid #dc2626; padding: 15px; margin: 20px 0;">
            <strong>Rejection Reason:</strong><br/>
            ${reason}
         </div>
         ${detailsHtml}
         <p style="margin-top: 20px;">Please review the document, make necessary corrections, and re-upload through your dashboard.</p>`
    );
    try {
        if (resend) {
            await resend.emails.send({ from: getFromAddress(), to: toEmail, subject: `Action Required: Document Rejected`, html });
        } else {
            await transporter.sendMail({ from: getFromAddress(), to: toEmail, subject: `Action Required: Document Rejected`, html });
        }
    } catch (e) { console.error("❌ Email Service (sendRejectionEmail) Error:", e); }
};

module.exports = {
    sendOtpEmail,
    sendTempPasswordEmail,
    sendDocumentNotification,
    sendRejectionEmail
};