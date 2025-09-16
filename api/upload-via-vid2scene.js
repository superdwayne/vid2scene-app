export default async function handler(req, res) {
  // Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const { apiKey, fileExtension, fileData, fileName } = req.body;
    
    if (!apiKey || !fileExtension || !fileData) {
      res.status(400).json({ error: 'Missing required fields: apiKey, fileExtension, fileData' });
      return;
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
      res.status(uploadUrlResponse.status).json({ 
        error: 'Failed to get upload URL', 
        details: errorText 
      });
      return;
    }

    const uploadData = await uploadUrlResponse.json();
    console.log('Got upload URL:', uploadData.url);

    // Step 2: Convert base64 data to binary
    const buffer = Buffer.from(fileData, 'base64');
    console.log(`File size: ${buffer.length} bytes`);

    // Step 3: Upload file directly from server to Azure
    const uploadResponse = await fetch(uploadData.url, {
      method: 'PUT',
      headers: {
        'x-ms-blob-type': 'BlockBlob',
        'Content-Type': getMimeType(fileExtension),
        'Content-Length': buffer.length.toString()
      },
      body: buffer
    });

    console.log(`Azure upload response: ${uploadResponse.status}`);

    if (!uploadResponse.ok) {
      const errorText = await uploadResponse.text();
      console.error('Azure upload failed:', errorText);
      res.status(500).json({ 
        error: 'File upload to Azure failed', 
        details: errorText,
        status: uploadResponse.status
      });
      return;
    }

    // Step 4: Create Vid2Scene job
    const jobResponse = await fetch('https://vid2scene.com/api/v1/submit-job/', {
      method: 'POST',
      headers: {
        'Authorization': `Api-Key ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        blob_name: uploadData.blob_name,
        title: fileName,
        public: false,
        reconstruction_method: 'glomap',
        training_max_num_gaussians: 300000,
        training_num_steps: 10000
      })
    });

    if (!jobResponse.ok) {
      const errorText = await jobResponse.text();
      console.error('Job creation failed:', errorText);
      res.status(jobResponse.status).json({ 
        error: 'Job creation failed', 
        details: errorText 
      });
      return;
    }

    const jobData = await jobResponse.json();
    console.log('Job created successfully:', jobData.job_id);

    res.status(200).json({
      success: true,
      uploadData,
      jobData,
      message: 'File uploaded and job created successfully'
    });

  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ 
      error: 'Upload process failed', 
      message: error.message 
    });
  }
}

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

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '50mb', // Allow larger files
    },
  },
  maxDuration: 300
};
