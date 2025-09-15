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
    const { path, ...otherParams } = req.query;
    const { method, headers, body } = req;

    // Build the target URL correctly
    const queryParams = new URLSearchParams(otherParams);
    const queryString = queryParams.toString();
    const targetUrl = `https://vid2scene.com${path}${queryString ? '?' + queryString : ''}`;
    
    console.log(`Proxying ${method} request to: ${targetUrl}`);
    console.log(`Original query:`, req.query);
    console.log(`Extracted path:`, path);
    console.log(`Other params:`, otherParams);
    console.log(`Final URL:`, targetUrl);

    // Forward the request to Vid2Scene API
    const forwardHeaders = {};
    
    // Forward important headers
    if (headers.authorization) {
      forwardHeaders.Authorization = headers.authorization;
    }
    if (headers['content-type']) {
      forwardHeaders['Content-Type'] = headers['content-type'];
    }
    if (headers.accept) {
      forwardHeaders.Accept = headers.accept;
    }

    const fetchOptions = {
      method,
      headers: forwardHeaders,
    };

    // Add body for POST/PUT requests
    if (method === 'POST' || method === 'PUT') {
      if (typeof body === 'string') {
        fetchOptions.body = body;
      } else if (Buffer.isBuffer(body)) {
        fetchOptions.body = body;
      } else {
        fetchOptions.body = JSON.stringify(body);
      }
    }

    const response = await fetch(targetUrl, fetchOptions);
    
    console.log(`Response status: ${response.status}`);

    // Handle redirects for download endpoints
    if ((response.status === 301 || response.status === 302) && path.includes('/download/')) {
      const location = response.headers.get('location');
      console.log(`Following redirect to: ${location}`);
      
      if (location) {
        // Download from Azure Blob Storage
        const blobResponse = await fetch(location, {
          method: 'GET',
          headers: {
            'User-Agent': 'Vid2Scene-App/1.0'
          }
        });

        if (blobResponse.ok) {
          // Set proper headers
          res.setHeader('Content-Type', blobResponse.headers.get('content-type') || 'application/octet-stream');
          res.setHeader('Content-Length', blobResponse.headers.get('content-length') || '0');
          
          // Stream the file content
          const buffer = await blobResponse.arrayBuffer();
          res.status(200).send(Buffer.from(buffer));
          return;
        }
      }
    }

    // Forward response headers
    response.headers.forEach((value, key) => {
      res.setHeader(key, value);
    });

    // Forward response
    if (response.headers.get('content-type')?.includes('application/json')) {
      const data = await response.json();
      res.status(response.status).json(data);
    } else {
      const buffer = await response.arrayBuffer();
      res.status(response.status).send(Buffer.from(buffer));
    }

  } catch (error) {
    console.error('Proxy error:', error);
    res.status(500).json({ 
      error: 'Proxy request failed', 
      message: error.message 
    });
  }
}
