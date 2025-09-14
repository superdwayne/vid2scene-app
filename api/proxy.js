export default async function handler(req, res) {
  // Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');

  // Handle preflight requests
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  try {
    // Extract the target path from the query parameter
    const { path } = req.query;
    
    if (!path) {
      return res.status(400).json({ error: 'Missing path parameter' });
    }

    // Construct the target URL
    const targetUrl = `https://vid2scene.com/api/v1/${Array.isArray(path) ? path.join('/') : path}`;
    
    console.log(`Proxying ${req.method} request to: ${targetUrl}`);
    console.log('Request body:', req.body);

    // Prepare the request body
    let requestBody = undefined;
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.body) {
      // req.body is already parsed in Vercel, so stringify it for the API
      requestBody = JSON.stringify(req.body);
      console.log('Stringified body:', requestBody);
    }

    // Forward the request to Vid2Scene API
    const response = await fetch(targetUrl, {
      method: req.method,
      headers: {
        'Authorization': req.headers.authorization,
        'Content-Type': req.headers['content-type'] || 'application/json',
      },
      body: requestBody,
      redirect: 'follow', // Follow redirects to get the actual file from cloud storage
    });

    console.log(`Response status: ${response.status}`);
    
    // Forward the response
    res.status(response.status);
    
    // Forward relevant headers
    const headersToForward = ['content-type', 'content-length', 'etag', 'last-modified'];
    headersToForward.forEach(header => {
      const value = response.headers.get(header);
      if (value) {
        res.setHeader(header, value);
      }
    });

    // Handle HEAD requests (no body)
    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    // Get response data for non-HEAD requests
    const data = await response.text();
    console.log('Response data length:', data.length);

    // Send response
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      res.json(JSON.parse(data));
    } else {
      res.send(data);
    }

  } catch (error) {
    console.error('Proxy error:', error);
    res.status(500).json({ error: 'Proxy request failed', details: error.message });
  }
}
