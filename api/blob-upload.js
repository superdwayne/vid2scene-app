module.exports = async function handler(req, res) {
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
    console.log(`Request path param:`, path);
    console.log(`Request headers:`, headers);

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
    if (headers['x-ms-blob-content-type']) {
      forwardHeaders['x-ms-blob-content-type'] = headers['x-ms-blob-content-type'];
    }

    const fetchOptions = {
      method,
      headers: forwardHeaders,
    };

    // Add body for PUT requests (file uploads)
    if (method === 'PUT') {
      if (req.body) {
        fetchOptions.body = req.body;
      } else if (req) {
        // Handle streaming body if bodyParser is disabled
        fetchOptions.body = req;
      }
    }

    console.log(`Sending request to Azure with headers:`, forwardHeaders);

    const response = await fetch(targetUrl, fetchOptions);
    
    console.log(`Blob response status: ${response.status}`);
    console.log(`Blob response headers:`, Object.fromEntries(response.headers.entries()));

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

module.exports.config = {
  api: {
    bodyParser: {
      sizeLimit: '4mb', // Match Vercel's ~4.5MB limit, use 4MB to be safe
    },
  },
  maxDuration: 300
}
