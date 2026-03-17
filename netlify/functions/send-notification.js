const { Resend } = require('resend');

const resend = new Resend('re_j94dMUtQ_A5unNpYhZqcYxFzitUa2TWhS');

exports.handler = async (event, context) => {
  // Enable CORS
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method not allowed' })
    };
  }

  try {
    console.log('Email notification function called');
    const requestBody = JSON.parse(event.body);
    const { 
      jobId, 
      fileName, 
      fileSize, 
      uploadTime, 
      userAgent, 
      type = 'upload', // 'upload' or 'completion'
      splatUrl,
      processingTime,
      errorMessage 
    } = requestBody;

    if (!jobId || !fileName) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Missing required fields: jobId, fileName' })
      };
    }

    // Determine device type
    const isMobile = /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(userAgent || '');
    const deviceType = isMobile ? 'Mobile' : 'Desktop';

    // Format file size
    const fileSizeMB = fileSize ? (fileSize / 1024 / 1024).toFixed(2) : 'Unknown';
    
    // Format upload time
    const uploadDate = uploadTime ? new Date(uploadTime).toLocaleString() : new Date().toLocaleString();

    // Format processing time
    const processingTimeFormatted = processingTime ? `${Math.round(processingTime / 60)} minutes` : 'Unknown';

    // Base URL for the app
    const appUrl = 'https://aesthetic-crumble-63e27e.netlify.app';

    let subject, emailContent;

    if (type === 'completion') {
      // Completion email
      subject = `🎉 Street Art Processing Complete - NDSM Archive`;
      
      if (errorMessage) {
        // Error completion
        emailContent = `
          <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 650px; margin: 0 auto; padding: 20px; background: #f8fafc;">
            <!-- Header with Logo -->
            <div style="background: linear-gradient(135deg, #7c3aed 0%, #3b82f6 100%); padding: 40px 30px; border-radius: 20px; text-align: center; margin-bottom: 30px; box-shadow: 0 10px 30px rgba(124, 58, 237, 0.3);">
              <img src="${appUrl}/ndsm-ar.png" alt="NDSM Archive" style="width: 80px; height: 80px; margin-bottom: 15px; border-radius: 15px; box-shadow: 0 8px 25px rgba(0, 0, 0, 0.15);">
              <h1 style="color: white; margin: 0; font-size: 32px; font-weight: 700; text-shadow: 0 2px 4px rgba(0,0,0,0.3);">🎨 NDSM Archive</h1>
              <p style="color: rgba(255,255,255,0.9); margin: 15px 0 0 0; font-size: 18px; font-weight: 500;">Processing Complete</p>
            </div>
            
            <!-- Error Status -->
            <div style="background: #fef2f2; padding: 25px; border-radius: 15px; border-left: 5px solid #ef4444; margin-bottom: 25px;">
              <h2 style="color: #dc2626; margin: 0 0 15px 0; font-size: 24px; display: flex; align-items: center;">
                ❌ Processing Failed
              </h2>
              <p style="color: #991b1b; margin: 0; font-size: 16px; line-height: 1.6;">
                Unfortunately, the Gaussian splat processing failed for this upload.
              </p>
              <div style="background: white; padding: 15px; border-radius: 8px; margin-top: 15px; border: 1px solid #fecaca;">
                <p style="margin: 0; color: #7f1d1d; font-family: monospace; font-size: 14px;">
                  <strong>Error:</strong> ${errorMessage}
                </p>
              </div>
            </div>
            
            <!-- Job Details -->
            <div style="background: white; padding: 25px; border-radius: 15px; box-shadow: 0 4px 15px rgba(0,0,0,0.1); margin-bottom: 25px;">
              <h3 style="color: #1f2937; margin: 0 0 20px 0; font-size: 20px; font-weight: 600;">📋 Job Details</h3>
              <table style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td style="padding: 12px 0; font-weight: 600; color: #374151; width: 140px; border-bottom: 1px solid #f3f4f6;">Job ID:</td>
                  <td style="padding: 12px 0; color: #6b7280; font-family: monospace; border-bottom: 1px solid #f3f4f6;">${jobId}</td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; font-weight: 600; color: #374151; border-bottom: 1px solid #f3f4f6;">File Name:</td>
                  <td style="padding: 12px 0; color: #6b7280; border-bottom: 1px solid #f3f4f6;">${fileName}</td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; font-weight: 600; color: #374151; border-bottom: 1px solid #f3f4f6;">File Size:</td>
                  <td style="padding: 12px 0; color: #6b7280; border-bottom: 1px solid #f3f4f6;">${fileSizeMB} MB</td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; font-weight: 600; color: #374151; border-bottom: 1px solid #f3f4f6;">Device:</td>
                  <td style="padding: 12px 0; color: #6b7280; border-bottom: 1px solid #f3f4f6;">${deviceType}</td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; font-weight: 600; color: #374151;">Processing Time:</td>
                  <td style="padding: 12px 0; color: #6b7280;">${processingTimeFormatted}</td>
                </tr>
              </table>
            </div>
            
            <!-- Action Button -->
            <div style="text-align: center; margin: 30px 0;">
              <a href="${appUrl}" style="display: inline-block; background: linear-gradient(135deg, #7c3aed 0%, #3b82f6 100%); color: white; padding: 15px 30px; border-radius: 12px; text-decoration: none; font-weight: 600; font-size: 16px; box-shadow: 0 4px 15px rgba(124, 58, 237, 0.4); transition: all 0.3s ease;">
                🔄 Try Another Upload
              </a>
            </div>
            
            <!-- Footer -->
            <div style="text-align: center; margin-top: 40px; padding: 25px; background: #f3f4f6; border-radius: 15px;">
              <p style="margin: 0; color: #6b7280; font-size: 16px; font-weight: 500;">
                Thank you for contributing to the NDSM Archive project! 🎨
              </p>
              <p style="margin: 10px 0 0 0; color: #9ca3af; font-size: 14px;">
                This email was sent automatically when processing completed.
              </p>
            </div>
          </div>
        `;
      } else {
        // Success completion
        emailContent = `
          <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 650px; margin: 0 auto; padding: 20px; background: #f8fafc;">
            <!-- Header with Logo -->
            <div style="background: linear-gradient(135deg, #7c3aed 0%, #3b82f6 100%); padding: 40px 30px; border-radius: 20px; text-align: center; margin-bottom: 30px; box-shadow: 0 10px 30px rgba(124, 58, 237, 0.3);">
              <img src="${appUrl}/ndsm-ar.png" alt="NDSM Archive" style="width: 80px; height: 80px; margin-bottom: 15px; border-radius: 15px; box-shadow: 0 8px 25px rgba(0, 0, 0, 0.15);">
              <h1 style="color: white; margin: 0; font-size: 32px; font-weight: 700; text-shadow: 0 2px 4px rgba(0,0,0,0.3);">🎨 NDSM Archive</h1>
              <p style="color: rgba(255,255,255,0.9); margin: 15px 0 0 0; font-size: 18px; font-weight: 500;">Processing Complete!</p>
            </div>
            
            <!-- Success Status -->
            <div style="background: #f0fdf4; padding: 25px; border-radius: 15px; border-left: 5px solid #10b981; margin-bottom: 25px;">
              <h2 style="color: #059669; margin: 0 0 15px 0; font-size: 24px; display: flex; align-items: center;">
                ✅ Gaussian Splat Ready!
              </h2>
              <p style="color: #047857; margin: 0; font-size: 16px; line-height: 1.6;">
                Your street art has been successfully processed into a 3D Gaussian splat and is now available for viewing!
              </p>
            </div>
            
            <!-- Job Details -->
            <div style="background: white; padding: 25px; border-radius: 15px; box-shadow: 0 4px 15px rgba(0,0,0,0.1); margin-bottom: 25px;">
              <h3 style="color: #1f2937; margin: 0 0 20px 0; font-size: 20px; font-weight: 600;">📋 Job Details</h3>
              <table style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td style="padding: 12px 0; font-weight: 600; color: #374151; width: 140px; border-bottom: 1px solid #f3f4f6;">Job ID:</td>
                  <td style="padding: 12px 0; color: #6b7280; font-family: monospace; border-bottom: 1px solid #f3f4f6;">${jobId}</td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; font-weight: 600; color: #374151; border-bottom: 1px solid #f3f4f6;">File Name:</td>
                  <td style="padding: 12px 0; color: #6b7280; border-bottom: 1px solid #f3f4f6;">${fileName}</td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; font-weight: 600; color: #374151; border-bottom: 1px solid #f3f4f6;">File Size:</td>
                  <td style="padding: 12px 0; color: #6b7280; border-bottom: 1px solid #f3f4f6;">${fileSizeMB} MB</td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; font-weight: 600; color: #374151; border-bottom: 1px solid #f3f4f6;">Device:</td>
                  <td style="padding: 12px 0; color: #6b7280; border-bottom: 1px solid #f3f4f6;">${deviceType}</td>
                </tr>
                <tr>
                  <td style="padding: 12px 0; font-weight: 600; color: #374151;">Processing Time:</td>
                  <td style="padding: 12px 0; color: #6b7280;">${processingTimeFormatted}</td>
                </tr>
              </table>
            </div>
            
            <!-- Action Buttons -->
            <div style="text-align: center; margin: 30px 0;">
              <a href="${appUrl}" style="display: inline-block; background: linear-gradient(135deg, #7c3aed 0%, #3b82f6 100%); color: white; padding: 15px 30px; border-radius: 12px; text-decoration: none; font-weight: 600; font-size: 16px; box-shadow: 0 4px 15px rgba(124, 58, 237, 0.4); margin: 0 10px; transition: all 0.3s ease;">
                🎨 View Splat
              </a>
              <a href="${appUrl}" style="display: inline-block; background: white; color: #7c3aed; padding: 15px 30px; border-radius: 12px; text-decoration: none; font-weight: 600; font-size: 16px; border: 2px solid #7c3aed; margin: 0 10px; transition: all 0.3s ease;">
                📱 Upload More
              </a>
            </div>
            
            <!-- Footer -->
            <div style="text-align: center; margin-top: 40px; padding: 25px; background: #f3f4f6; border-radius: 15px;">
              <p style="margin: 0; color: #6b7280; font-size: 16px; font-weight: 500;">
                Thank you for contributing to the NDSM Archive project! 🎨
              </p>
              <p style="margin: 10px 0 0 0; color: #9ca3af; font-size: 14px;">
                This email was sent automatically when processing completed.
              </p>
            </div>
          </div>
        `;
      }
    } else {
      // Upload email
      subject = `🎨 New Street Art Upload - NDSM Archive`;
      
      emailContent = `
        <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 650px; margin: 0 auto; padding: 20px; background: #f8fafc;">
          <!-- Header with Logo -->
          <div style="background: linear-gradient(135deg, #7c3aed 0%, #3b82f6 100%); padding: 40px 30px; border-radius: 20px; text-align: center; margin-bottom: 30px; box-shadow: 0 10px 30px rgba(124, 58, 237, 0.3);">
            <img src="${appUrl}/ndsm-ar.png" alt="NDSM Archive" style="width: 80px; height: 80px; margin-bottom: 15px; border-radius: 15px; box-shadow: 0 8px 25px rgba(0, 0, 0, 0.15);">
            <h1 style="color: white; margin: 0; font-size: 32px; font-weight: 700; text-shadow: 0 2px 4px rgba(0,0,0,0.3);">🎨 NDSM Archive</h1>
            <p style="color: rgba(255,255,255,0.9); margin: 15px 0 0 0; font-size: 18px; font-weight: 500;">New Street Art Contribution</p>
          </div>
          
          <!-- Processing Status -->
          <div style="background: #fef3c7; padding: 25px; border-radius: 15px; border-left: 5px solid #f59e0b; margin-bottom: 25px;">
            <h2 style="color: #d97706; margin: 0 0 15px 0; font-size: 24px; display: flex; align-items: center;">
              ⏳ Processing Started
            </h2>
            <p style="color: #92400e; margin: 0; font-size: 16px; line-height: 1.6;">
              The Gaussian splat processing has begun. You'll receive another email when it's complete!
            </p>
          </div>
          
          <!-- Upload Details -->
          <div style="background: white; padding: 25px; border-radius: 15px; box-shadow: 0 4px 15px rgba(0,0,0,0.1); margin-bottom: 25px;">
            <h3 style="color: #1f2937; margin: 0 0 20px 0; font-size: 20px; font-weight: 600;">📹 Upload Details</h3>
            <table style="width: 100%; border-collapse: collapse;">
              <tr>
                <td style="padding: 12px 0; font-weight: 600; color: #374151; width: 140px; border-bottom: 1px solid #f3f4f6;">Job ID:</td>
                <td style="padding: 12px 0; color: #6b7280; font-family: monospace; border-bottom: 1px solid #f3f4f6;">${jobId}</td>
              </tr>
              <tr>
                <td style="padding: 12px 0; font-weight: 600; color: #374151; border-bottom: 1px solid #f3f4f6;">File Name:</td>
                <td style="padding: 12px 0; color: #6b7280; border-bottom: 1px solid #f3f4f6;">${fileName}</td>
              </tr>
              <tr>
                <td style="padding: 12px 0; font-weight: 600; color: #374151; border-bottom: 1px solid #f3f4f6;">File Size:</td>
                <td style="padding: 12px 0; color: #6b7280; border-bottom: 1px solid #f3f4f6;">${fileSizeMB} MB</td>
              </tr>
              <tr>
                <td style="padding: 12px 0; font-weight: 600; color: #374151; border-bottom: 1px solid #f3f4f6;">Device:</td>
                <td style="padding: 12px 0; color: #6b7280; border-bottom: 1px solid #f3f4f6;">${deviceType}</td>
              </tr>
              <tr>
                <td style="padding: 12px 0; font-weight: 600; color: #374151;">Upload Time:</td>
                <td style="padding: 12px 0; color: #6b7280;">${uploadDate}</td>
              </tr>
            </table>
          </div>
          
          <!-- Action Button -->
          <div style="text-align: center; margin: 30px 0;">
            <a href="${appUrl}" style="display: inline-block; background: linear-gradient(135deg, #7c3aed 0%, #3b82f6 100%); color: white; padding: 15px 30px; border-radius: 12px; text-decoration: none; font-weight: 600; font-size: 16px; box-shadow: 0 4px 15px rgba(124, 58, 237, 0.4); transition: all 0.3s ease;">
              📱 View Progress
            </a>
          </div>
          
          <!-- Footer -->
          <div style="text-align: center; margin-top: 40px; padding: 25px; background: #f3f4f6; border-radius: 15px;">
            <p style="margin: 0; color: #6b7280; font-size: 16px; font-weight: 500;">
              Thank you for contributing to the NDSM Archive project! 🎨
            </p>
            <p style="margin: 10px 0 0 0; color: #9ca3af; font-size: 14px;">
              This email was sent automatically when someone uploaded street art for preservation.
            </p>
          </div>
        </div>
      `;
    }

    // Send email notification
    const emailData = await resend.emails.send({
      from: 'NDSM Archive <noreply@streetartmapamsterdam.nl>',
      to: ['superdwayne@gmail.com'],
      subject: subject,
      html: emailContent
    });

    console.log('Email sent successfully:', emailData);

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        success: true,
        message: 'Email notification sent successfully',
        emailId: emailData.data?.id,
        type: type
      })
    };

  } catch (error) {
    console.error('Email notification error:', error);
    
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: 'Failed to send email notification',
        message: error.message
      })
    };
  }
};