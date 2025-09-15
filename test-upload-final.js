const { chromium } = require('playwright');
const fs = require('fs');

async function testUpload() {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();
  
  // Track all blob-upload requests
  const uploadRequests = [];
  
  page.on('request', request => {
    if (request.url().includes('blob-upload')) {
      const headers = request.headers();
      uploadRequests.push({
        method: request.method(),
        url: request.url(),
        headers: headers,
        chunkIndex: headers['x-chunk-index'],
        totalChunks: headers['x-total-chunks'],
        uploadId: headers['x-upload-id'],
        finalize: headers['x-finalize']
      });
      console.log(`\n→ ${request.method()} ${request.url()}`);
      if (headers['x-chunk-index']) {
        console.log(`  Chunk ${parseInt(headers['x-chunk-index']) + 1}/${headers['x-total-chunks']}`);
      }
      if (headers['x-finalize']) {
        console.log(`  FINALIZE: ${headers['x-finalize']}`);
      }
    }
  });
  
  page.on('response', async response => {
    if (response.url().includes('blob-upload')) {
      console.log(`← ${response.status()} ${response.url()}`);
      if (!response.ok()) {
        try {
          const text = await response.text();
          console.log(`  ERROR: ${text}`);
        } catch (e) {
          console.log(`  ERROR: Could not read response text`);
        }
      }
    }
  });
  
  page.on('console', msg => {
    const text = msg.text();
    if (text.includes('chunk') || text.includes('Finaliz') || text.includes('upload') || text.includes('ERROR') || text.includes('Failed')) {
      console.log(`CONSOLE: ${text}`);
    }
  });
  
  try {
    console.log('Opening app...');
    await page.goto('https://vid2scene-public-i1n634pvx-dpms-projects-8cd1083b.vercel.app');
    await page.waitForTimeout(3000);
    
    // Set API key
    console.log('Setting API key...');
    const apiKeyInput = page.locator('input[type="password"]');
    await apiKeyInput.fill('yXL3FOrBYh4gRUGLDNR5GgdUdRjMjTz5KoAnJpJD8kVGpqWB');
    
    // Create a test file that will trigger chunking (5MB)
    console.log('Creating 5MB test file...');
    const testContent = Buffer.alloc(5 * 1024 * 1024, 'A'); // 5MB of 'A's
    const testFilePath = '/tmp/test-upload-5mb.mov';
    fs.writeFileSync(testFilePath, testContent);
    
    // Upload the file
    console.log('Uploading file...');
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles(testFilePath);
    
    // Click start processing
    console.log('Starting processing...');
    await page.click('button:has-text("🚀 Start Gaussian Splatting")');
    
    // Wait for upload process
    console.log('Waiting for upload to complete...');
    await page.waitForTimeout(45000); // Wait 45 seconds
    
    // Clean up
    fs.unlinkSync(testFilePath);
    
    console.log('\n=== UPLOAD SUMMARY ===');
    console.log(`Total requests: ${uploadRequests.length}`);
    
    const chunkRequests = uploadRequests.filter(r => r.chunkIndex !== undefined);
    const finalizeRequests = uploadRequests.filter(r => r.finalize === 'true');
    
    console.log(`Chunk uploads: ${chunkRequests.length}`);
    console.log(`Finalize requests: ${finalizeRequests.length}`);
    
    if (chunkRequests.length > 0) {
      console.log('\nChunk details:');
      chunkRequests.forEach(req => {
        console.log(`  Chunk ${parseInt(req.chunkIndex) + 1}/${req.totalChunks} (uploadId: ${req.uploadId})`);
      });
    }
    
    if (finalizeRequests.length > 0) {
      console.log('\nFinalize requests:');
      finalizeRequests.forEach(req => {
        console.log(`  Upload ID: ${req.uploadId}, Total chunks: ${req.totalChunks}`);
        console.log(`  URL: ${req.url}`);
      });
    }
    
  } catch (error) {
    console.error('Test failed:', error);
  } finally {
    await browser.close();
  }
}

testUpload().catch(console.error);
