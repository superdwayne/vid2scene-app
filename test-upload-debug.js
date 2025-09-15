const { chromium } = require('playwright');

async function testUpload() {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();
  
  // Listen to all network requests
  page.on('request', request => {
    if (request.url().includes('blob-upload')) {
      console.log(`→ REQUEST: ${request.method()} ${request.url()}`);
      console.log(`  Headers:`, request.headers());
    }
  });
  
  page.on('response', response => {
    if (response.url().includes('blob-upload')) {
      console.log(`← RESPONSE: ${response.status()} ${response.url()}`);
    }
  });
  
  // Listen to console logs
  page.on('console', msg => {
    if (msg.text().includes('chunk') || msg.text().includes('Finaliz') || msg.text().includes('upload')) {
      console.log(`CONSOLE: ${msg.text()}`);
    }
  });
  
  try {
    console.log('Opening app...');
    await page.goto('https://vid2scene-public-i1n634pvx-dpms-projects-8cd1083b.vercel.app');
    
    // Set API key
    console.log('Setting API key...');
    await page.fill('input[placeholder="Enter your API key"]', 'yXL3FOrBYh4gRUGLDNR5GgdUdRjMjTz5KoAnJpJD8kVGpqWB');
    await page.click('button:has-text("Set API Key")');
    
    // Wait a moment for API key to be set
    await page.waitForTimeout(1000);
    
    // Create a small test file (just a few MB to test the chunking logic)
    console.log('Creating test file...');
    const testFileContent = 'A'.repeat(5 * 1024 * 1024); // 5MB file to trigger chunking
    const testBlob = new Blob([testFileContent], { type: 'video/mp4' });
    
    // Upload the test file
    console.log('Starting upload test...');
    const fileInput = await page.locator('input[type="file"]');
    
    // Create a temporary file for the test
    const fs = require('fs');
    const testFilePath = '/tmp/test-upload.mp4';
    fs.writeFileSync(testFilePath, Buffer.from(testFileContent));
    
    await fileInput.setInputFiles(testFilePath);
    
    // Click upload/process button
    await page.click('button:has-text("Start Processing")');
    
    // Wait for upload to complete or fail
    console.log('Waiting for upload result...');
    await page.waitForTimeout(30000); // Wait 30 seconds
    
    // Check for any error messages
    const errorElements = await page.locator('.error, [class*="error"]').all();
    for (const errorEl of errorElements) {
      const errorText = await errorEl.textContent();
      if (errorText && errorText.trim()) {
        console.log(`ERROR FOUND: ${errorText}`);
      }
    }
    
    // Clean up
    fs.unlinkSync(testFilePath);
    
  } catch (error) {
    console.error('Test failed:', error);
  } finally {
    await browser.close();
  }
}

testUpload().catch(console.error);
