export const config = {
  runtime: 'edge',
}

export default async function handler(req) {
  // Enable CORS
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'PUT, OPTIONS',
    'Access-Control-Allow-Headers': '*',
  }

  // Handle preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders })
  }

  // Only allow PUT requests for blob uploads
  if (req.method !== 'PUT') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { 
      status: 405, 
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }

  try {
    const url = new URL(req.url)
    const targetUrl = url.searchParams.get('url')
    
    if (!targetUrl) {
      return new Response(JSON.stringify({ error: 'Missing url parameter' }), { 
        status: 400, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    console.log(`Edge: Proxying blob upload to: ${targetUrl}`)

    // Get headers from the request
    const contentType = req.headers.get('content-type') || 'application/octet-stream'
    const blobType = req.headers.get('x-ms-blob-type') || 'BlockBlob'

    // Forward the PUT request to Azure Blob Storage
    const response = await fetch(targetUrl, {
      method: 'PUT',
      headers: {
        'x-ms-blob-type': blobType,
        'Content-Type': contentType,
      },
      body: req.body,
      duplex: 'half'
    })

    console.log(`Edge: Blob upload response: ${response.status} ${response.statusText}`)

    // Forward the response
    const responseHeaders = { ...corsHeaders }
    
    // Copy relevant headers
    const headersToForward = ['etag', 'last-modified', 'content-md5', 'x-ms-request-id']
    headersToForward.forEach(header => {
      const value = response.headers.get(header)
      if (value) {
        responseHeaders[header] = value
      }
    })

    if (response.ok) {
      return new Response(null, { 
        status: response.status, 
        headers: responseHeaders 
      })
    } else {
      const errorText = await response.text()
      return new Response(errorText, { 
        status: response.status, 
        headers: { ...responseHeaders, 'Content-Type': 'text/plain' }
      })
    }

  } catch (error) {
    console.error('Edge blob upload proxy error:', error)
    return new Response(JSON.stringify({ 
      error: 'Blob upload proxy failed', 
      details: error.message 
    }), { 
      status: 500, 
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }
}
