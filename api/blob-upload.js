import fetch from 'node-fetch';

export default async function handler(req, res) {
  // Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  try {
    const { path } = req.query;
    const { method, headers } = req;

    // Build the Azure Blob Storage URL
    const targetUrl = `https://vid2scenestorage.blob.core.windows.net${path}`;
    
    console.log(`Proxying blob ${method} request to: ${targetUrl}`);

    // Forward the request to Azure Blob Storage
    const forwardHeaders = {};
    
    // Forward important headers for blob storage
    if (headers['x-ms-blob-type']) {
      forwardHeaders['x-ms-blob-type'] = headers['x-ms-blob-type'];
    }
    if (headers['content-type']) {
      forwardHeaders['Content-Type'] = headers['content-type'];
    }
    if (headers['content-length']) {
      forwardHeaders['Content-Length'] = headers['content-length'];
    }

    const fetchOptions = {
      method,
      headers: forwardHeaders,
    };

    // Add body for PUT requests (file uploads)
    if (method === 'PUT' && req.body) {
      fetchOptions.body = req.body;
    }

    const response = await fetch(targetUrl, fetchOptions);
    
    console.log(`Blob response status: ${response.status}`);

    // Forward response headers
    response.headers.forEach((value, key) => {
      res.setHeader(key, value);
    });

    if (response.ok) {
      res.status(response.status).end();
    } else {
      const errorText = await response.text();
      console.error('Blob upload failed:', errorText);
      res.status(response.status).send(errorText);
    }

  } catch (error) {
    console.error('Blob upload error:', error);
    res.status(500).json({ 
      error: 'Blob upload failed', 
      message: error.message 
    });
  }
}

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '100mb',
    },
  },
}
