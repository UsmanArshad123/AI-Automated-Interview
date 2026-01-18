const nodemailer = require('nodemailer');

function createTransporter() {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD) {
    console.warn('email user and email password not configured in env file');
    console.warn('email service will not work until configured');
  }

  return nodemailer.createTransport({
    service: 'gmail', 
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASSWORD
    }
  });
}


// html email template for interview invitation
function generateInterviewEmailHTML(candidateName, interviewLink, positionTitle, companyName, expirationDate) {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body {
      font-family: 'Arial', sans-serif;
      line-height: 1.6;
      color: #333;
      max-width: 600px;
      margin: 0 auto;
      padding: 20px;
    }
    .header {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 30px;
      text-align: center;
      border-radius: 8px 8px 0 0;
    }
    .content {
      background: #f9f9f9;
      padding: 30px;
      border: 1px solid #ddd;
      border-top: none;
      border-radius: 0 0 8px 8px;
    }
    .button {
      display: inline-block;
      background: #4CAF50;
      color: white;
      padding: 15px 30px;
      text-decoration: none;
      border-radius: 5px;
      margin: 20px 0;
      font-weight: bold;
    }
    .link-box {
      background: white;
      padding: 15px;
      border: 1px solid #ddd;
      border-radius: 5px;
      word-break: break-all;
      font-size: 0.9rem;
      color: #666;
      margin: 20px 0;
    }
    .footer {
      text-align: center;
      color: #666;
      font-size: 0.85rem;
      margin-top: 30px;
      padding-top: 20px;
      border-top: 1px solid #ddd;
    }
    .highlight {
      background: #fff3cd;
      padding: 15px;
      border-left: 4px solid #ffc107;
      margin: 20px 0;
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>Interview Invitation</h1>
  </div>

  <div class="content">
    <h2>Hello ${candidateName},</h2>

    <p>Congratulations! We are pleased to inform you that your application for the position of <strong>${positionTitle}</strong> at <strong>${companyName}</strong> has been reviewed and selected for the next stage.</p>

    <p>You have been invited to complete an online interview assessment.</p>

    <div class="highlight">
      <strong>Important:</strong> This interview link expires on <strong>${expirationDate.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</strong>
    </div>

    <h3>Next Steps:</h3>
    <ol>
      <li>Click the button below to access your interview portal</li>
      <li>Create an account or login if you already have one</li>
      <li>Complete the interview assessment</li>
      <li>Submit your responses</li>
    </ol>

    <center>
      <a href="${interviewLink}" class="button">Start Your Interview</a>
    </center>

    <p style="text-align: center; color: #666; font-size: 0.9rem;">
      Or copy and paste this link in your browser:
    </p>
    <div class="link-box">
      ${interviewLink}
    </div>

    <h3>Interview Tips:</h3>
    <ul>
      <li>Ensure you have a stable internet connection</li>
      <li>Use a laptop or desktop computer (recommended)</li>
      <li>Find a quiet, well-lit environment</li>
      <li>Have your camera and microphone ready</li>
      <li>Allow sufficient time to complete the interview</li>
    </ul>

    <p>If you have any questions or encounter any issues, please don't hesitate to contact us.</p>

    <p>We look forward to learning more about you!</p>

    <p>Best regards,<br>
    <strong>${companyName} Recruitment Team</strong></p>
  </div>

  <div class="footer">
    <p>This is an automated email from HireSmart. Please do not reply to this email.</p>
    <p>&copy; ${new Date().getFullYear()} HireSmart. All rights reserved.</p>
  </div>
</body>
</html>
  `;
}

function generateInterviewEmailText(candidateName, interviewLink, positionTitle, companyName, expirationDate) {
  return `
Hello ${candidateName},

Congratulations! You have been selected for an interview for the position of ${positionTitle} at ${companyName}.

Interview Link:
${interviewLink}

This link expires on: ${expirationDate.toLocaleDateString()}

Next Steps:
1. Click the link above to access your interview portal
2. Create an account or login if you already have one
3. Complete the interview assessment
4. Submit your responses

Interview Tips:
- Ensure you have a stable internet connection
- Use a laptop or desktop computer (recommended)
- Find a quiet, well-lit environment
- Have your camera and microphone ready

If you have any questions, please contact us.

Best regards,
${companyName} Recruitment Team

---
This is an automated email from HireSmart.
  `;
}


// send interview invitation email to candidate
async function sendInterviewInvitation(options) {
  try {
    const { to, candidateName, interviewLink, positionTitle, companyName, expirationDate } = options;
    if (!to || !candidateName || !interviewLink || !positionTitle || !companyName) {
      throw new Error('Missing required email fields');
    }

    const transporter = createTransporter();

    const htmlContent = generateInterviewEmailHTML(
      candidateName,
      interviewLink,
      positionTitle,
      companyName,
      expirationDate
    );

    const textContent = generateInterviewEmailText(
      candidateName,
      interviewLink,
      positionTitle,
      companyName,
      expirationDate
    );

    // send email
    const info = await transporter.sendMail({
      from: `"${companyName} - HireSmart" <${process.env.EMAIL_USER}>`,
      to: to,
      subject: `Interview Invitation - ${positionTitle} at ${companyName}`,
      text: textContent,
      html: htmlContent
    });

    console.log(`email sent to ${to} (message id: ${info.messageId})`);

    return {
      success: true,
      messageId: info.messageId,
      recipient: to
    };

  } catch (error) {
    console.error(`failed to send email to ${options.to}:`, error.message);

    return {
      success: false,
      error: error.message,
      recipient: options.to
    };
  }
}

// test email configuration by sending test email
async function testEmailConfiguration(testRecipient) {
  try {
    console.log('testing email configuration');

    const result = await sendInterviewInvitation({
      to: testRecipient,
      candidateName: 'Test Candidate',
      interviewLink: 'http://localhost:3000/interview-signup/test-token',
      positionTitle: 'Test Position',
      companyName: 'Test Company',
      expirationDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    });

    if (result.success) {
      console.log('email configuration test passed');
      return true;
    } else {
      console.error('email configuration test failed');
      return false;
    }

  } catch (error) {
    console.error('email configuration test error:', error);
    return false;
  }
}

// exports

module.exports = {
  sendInterviewInvitation,
  testEmailConfiguration
};
