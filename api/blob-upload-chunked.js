export const config = {
  runtime: 'edge',
}

export default async function handler(req) {
  // Enable CORS
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': '*',
  }

  // Handle preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { 
      status: 405, 
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }

  try {
    const action = req.headers.get('X-Upload-Action')
    
    // If no action header, try to get from JSON body (for commit-blocks)
    if (!action) {
      const body = await req.json()
      if (body.action === 'commit-blocks') {
        // Commit all blocks to create the final blob
        const { uploadUrl, blockIds } = body
        
        const blockListXml = `<?xml version="1.0" encoding="utf-8"?>
<BlockList>
${blockIds.map(blockId => `  <Latest>${blockId}</Latest>`).join('\n')}
</BlockList>`

        const commitUrl = `${uploadUrl}&comp=blocklist`
        
        const response = await fetch(commitUrl, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/xml',
            'x-ms-blob-content-type': 'video/quicktime'
          },
          body: blockListXml
        })

        if (!response.ok) {
          const errorText = await response.text()
          return new Response(JSON.stringify({ 
            error: `Block commit failed: ${response.status}`, 
            details: errorText 
          }), { 
            status: response.status, 
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          })
        }

        return new Response(JSON.stringify({ success: true }), { 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        })
      }
    }
    
    if (action === 'upload-chunk') {
      // Get metadata from headers
      const uploadUrl = decodeURIComponent(req.headers.get('X-Upload-Url'))
      const chunkIndex = parseInt(req.headers.get('X-Chunk-Index'))
      const totalChunks = parseInt(req.headers.get('X-Total-Chunks'))
      const blockId = req.headers.get('X-Block-Id')
      
      console.log(`Chunked upload: ${action}, chunk ${chunkIndex + 1}/${totalChunks}`)
      
      // Upload the chunk as a block
      const chunkUrl = `${uploadUrl}&comp=block&blockid=${encodeURIComponent(blockId)}`
      
      const response = await fetch(chunkUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/octet-stream',
        },
        body: req.body
      })

      if (!response.ok) {
        const errorText = await response.text()
        return new Response(JSON.stringify({ 
          error: `Chunk upload failed: ${response.status}`, 
          details: errorText 
        }), { 
          status: response.status, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        })
      }

      return new Response(JSON.stringify({ success: true }), { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    return new Response(JSON.stringify({ error: 'Invalid action' }), { 
      status: 400, 
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })

  } catch (error) {
    console.error('Chunked upload error:', error)
    return new Response(JSON.stringify({ 
      error: 'Chunked upload failed', 
      details: error.message 
    }), { 
      status: 500, 
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }
}
