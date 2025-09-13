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
    const { action, uploadUrl, chunk, chunkIndex, totalChunks, blockIds } = await req.json()
    
    console.log(`Chunked upload: ${action}, chunk ${chunkIndex}/${totalChunks}`)

    if (action === 'upload-chunk') {
      // Upload a single chunk as a block
      const blockId = blockIds[chunkIndex]
      const chunkUrl = `${uploadUrl}&comp=block&blockid=${encodeURIComponent(blockId)}`
      
      // Convert base64 chunk back to binary
      const chunkData = Uint8Array.from(atob(chunk), c => c.charCodeAt(0))
      
      const response = await fetch(chunkUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/octet-stream',
        },
        body: chunkData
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

    } else if (action === 'commit-blocks') {
      // Commit all blocks to create the final blob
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
