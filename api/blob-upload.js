// Simple in-memory chunk storage (for demo - in production use proper storage)
const chunkStorage = new Map();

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
    const { path, chunkIndex, totalChunks, uploadId } = req.query;
    const { method, headers } = req;

    // Handle chunk finalization (detected by header)
    if (headers['x-finalize'] === 'true' && method === 'POST') {
      const finalizeUploadId = headers['x-upload-id'];
      const finalizeTotalChunks = parseInt(headers['x-total-chunks']);
      console.log(`Finalizing chunked upload: ${finalizeUploadId}`);
      return await finalizeChunkedUpload(req, res, path, finalizeUploadId, finalizeTotalChunks);
    }

    // Handle chunked upload
    if (chunkIndex !== undefined && totalChunks !== undefined && uploadId) {
      console.log(`Handling chunk ${parseInt(chunkIndex) + 1}/${totalChunks} for upload ${uploadId}`);
      return await handleChunkUpload(req, res, path, parseInt(chunkIndex), parseInt(totalChunks), uploadId);
    }

    // Handle regular single file upload
    const targetUrl = `https://vid2scenestorage.blob.core.windows.net${path}`;
    
    console.log(`Proxying blob ${method} request to: ${targetUrl}`);
    console.log(`Request path param:`, path);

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
        fetchOptions.body = req;
      }
    }

    console.log(`Sending request to Azure with headers:`, forwardHeaders);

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

async function handleChunkUpload(req, res, path, chunkIndex, totalChunks, uploadId) {
  try {
    console.log(`Storing chunk ${chunkIndex + 1}/${totalChunks} for upload ${uploadId}`);
    
    // Store the chunk temporarily
    const chunkKey = `${uploadId}_${chunkIndex}`;
    
    // Read the chunk data
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(chunk);
    }
    const chunkData = Buffer.concat(chunks);
    
    // Store chunk in memory (in production, use proper storage like Redis or disk)
    if (!chunkStorage.has(uploadId)) {
      chunkStorage.set(uploadId, {
        chunks: new Map(),
        metadata: {
          path,
          totalChunks,
          receivedChunks: 0
        }
      });
    }
    
    const uploadData = chunkStorage.get(uploadId);
    uploadData.chunks.set(chunkIndex, chunkData);
    uploadData.metadata.receivedChunks++;
    
    console.log(`Chunk ${chunkIndex + 1}/${totalChunks} stored successfully. Total received: ${uploadData.metadata.receivedChunks}`);
    
    res.status(200).json({ 
      success: true, 
      chunkIndex, 
      receivedChunks: uploadData.metadata.receivedChunks 
    });
    
  } catch (error) {
    console.error('Chunk upload error:', error);
    res.status(500).json({ 
      error: 'Chunk upload failed', 
      message: error.message 
    });
  }
}

async function finalizeChunkedUpload(req, res, path, uploadId, totalChunks) {
  try {
    console.log(`Finalizing upload ${uploadId} with ${totalChunks} chunks`);
    
    const uploadData = chunkStorage.get(uploadId);
    if (!uploadData) {
      throw new Error(`Upload ${uploadId} not found`);
    }
    
    if (uploadData.metadata.receivedChunks !== totalChunks) {
      throw new Error(`Missing chunks: received ${uploadData.metadata.receivedChunks}, expected ${totalChunks}`);
    }
    
    // Reassemble the file from chunks
    const fileChunks = [];
    for (let i = 0; i < totalChunks; i++) {
      const chunkData = uploadData.chunks.get(i);
      if (!chunkData) {
        throw new Error(`Missing chunk ${i}`);
      }
      fileChunks.push(chunkData);
    }
    
    const completeFile = Buffer.concat(fileChunks);
    console.log(`Reassembled file: ${completeFile.length} bytes`);
    
    // Upload the complete file to Azure
    const targetUrl = `https://vid2scenestorage.blob.core.windows.net${path}`;
    console.log(`Uploading reassembled file to: ${targetUrl}`);
    
    const response = await fetch(targetUrl, {
      method: 'PUT',
      headers: {
        'x-ms-blob-type': 'BlockBlob',
        'Content-Type': req.headers['x-original-content-type'] || 'application/octet-stream',
        'Content-Length': completeFile.length.toString()
      },
      body: completeFile
    });
    
    // Clean up stored chunks
    chunkStorage.delete(uploadId);
    
    if (response.ok) {
      console.log(`Chunked upload ${uploadId} completed successfully`);
      res.status(200).json({ 
        success: true, 
        message: 'Chunked upload completed successfully',
        totalSize: completeFile.length
      });
    } else {
      const errorText = await response.text();
      console.error('Final upload to Azure failed:', errorText);
      res.status(response.status).json({ 
        error: 'Final upload failed', 
        message: errorText 
      });
    }
    
  } catch (error) {
    console.error('Finalize upload error:', error);
    
    // Clean up on error
    chunkStorage.delete(uploadId);
    
    res.status(500).json({ 
      error: 'Finalize upload failed', 
      message: error.message 
    });
  }
}

module.exports.config = {
  api: {
    bodyParser: false, // Disable to handle streaming for chunked uploads
  },
  maxDuration: 300
}
