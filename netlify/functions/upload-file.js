const fetch = require('node-fetch');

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
    console.log('Function called, parsing body...');
    console.log(`Request body size: ${event.body ? event.body.length : 0} characters`);
    
    // Check if request body is too large (Netlify 6MB limit)
    if (event.body && event.body.length > 6 * 1024 * 1024) {
      console.error('Request body too large for Netlify function');
      return {
        statusCode: 413,
        headers,
        body: JSON.stringify({ 
          error: 'File too large', 
          message: 'File exceeds Netlify function size limit (6MB). Please compress your video.',
          size: `${(event.body.length / 1024 / 1024).toFixed(2)}MB`
        })
      };
    }
    
    const requestBody = JSON.parse(event.body);
    const { apiKey, fileData, fileExtension, fileName } = requestBody;

    if (!apiKey || !fileData || !fileExtension) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Missing required fields' })
      };
    }

    console.log(`Processing upload: ${fileName} (${fileExtension})`);

    // Step 1: Get upload URL from Vid2Scene
    const uploadUrlResponse = await fetch('https://vid2scene.com/api/v1/generate-upload-url/', {
      method: 'POST',
      headers: {
        'Authorization': `Api-Key ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ file_extension: fileExtension })
    });

    if (!uploadUrlResponse.ok) {
      const errorText = await uploadUrlResponse.text();
      console.error('Failed to get upload URL:', errorText);
      return {
        statusCode: uploadUrlResponse.status,
        headers,
        body: JSON.stringify({ error: 'Failed to get upload URL', details: errorText })
      };
    }

    const uploadData = await uploadUrlResponse.json();
    console.log('Got upload URL from Vid2Scene');

    // Step 2: Convert base64 to buffer and upload to Azure
    const buffer = Buffer.from(fileData, 'base64');
    console.log(`File size: ${buffer.length} bytes`);

    const uploadResponse = await fetch(uploadData.url, {
      method: 'PUT',
      headers: {
        'x-ms-blob-type': 'BlockBlob',
        'Content-Type': getMimeType(fileExtension),
        'Content-Length': buffer.length.toString()
      },
      body: buffer
    });

    if (!uploadResponse.ok) {
      const errorText = await uploadResponse.text();
      console.error('Azure upload failed:', errorText);
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ error: 'File upload failed', details: errorText })
      };
    }

    console.log('File uploaded to Azure successfully');

    // Return upload data so frontend can create job
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        success: true,
        uploadData,
        message: 'File uploaded successfully'
      })
    };

  } catch (error) {
    console.error('Upload error:', error);
    
    // Return more detailed error information
    const errorMessage = error.message || 'Unknown error';
    const errorType = error.name || 'Error';
    
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ 
        error: 'Upload process failed', 
        message: errorMessage,
        type: errorType,
        details: error.toString()
      })
    };
  }
};

function getMimeType(extension) {
  const mimeTypes = {
    'mp4': 'video/mp4',
    'mov': 'video/quicktime',
    'avi': 'video/x-msvideo',
    'mkv': 'video/x-matroska',
    'webm': 'video/webm'
  };
  return mimeTypes[extension.toLowerCase()] || 'application/octet-stream';
}
