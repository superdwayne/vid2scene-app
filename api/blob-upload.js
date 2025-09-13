export default async function handler(req, res) {
  // Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');

  // Handle preflight requests
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  // Only allow PUT requests for blob uploads
  if (req.method !== 'PUT') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Extract the target URL from the query parameter
    const { url } = req.query;
    
    if (!url) {
      return res.status(400).json({ error: 'Missing url parameter' });
    }

    console.log(`Proxying blob upload to: ${url}`);

    // Forward the PUT request to Azure Blob Storage
    const response = await fetch(url, {
      method: 'PUT',
      headers: {
        'x-ms-blob-type': req.headers['x-ms-blob-type'] || 'BlockBlob',
        'Content-Type': req.headers['content-type'] || 'application/octet-stream',
        'Content-Length': req.headers['content-length']
      },
      body: req.body
    });

    console.log(`Blob upload response: ${response.status} ${response.statusText}`);

    // Forward the response status and headers
    res.status(response.status);
    
    // Copy relevant headers
    const responseHeaders = ['etag', 'last-modified', 'content-md5', 'x-ms-request-id'];
    responseHeaders.forEach(header => {
      const value = response.headers.get(header);
      if (value) {
        res.setHeader(header, value);
      }
    });

    // Send response
    if (response.ok) {
      res.end();
    } else {
      const errorText = await response.text();
      res.send(errorText);
    }

  } catch (error) {
    console.error('Blob upload proxy error:', error);
    res.status(500).json({ error: 'Blob upload proxy failed', details: error.message });
  }
}
