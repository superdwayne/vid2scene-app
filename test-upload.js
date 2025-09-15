import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

async function testUpload() {
  const browser = await chromium.launch({ 
    headless: false,
    slowMo: 1000
  });
  
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 }
  });
  
  const page = await context.newPage();
  
  // Capture console logs
  page.on('console', msg => {
    if (msg.text().includes('upload') || msg.text().includes('blob') || msg.text().includes('proxy') || msg.text().includes('Azure')) {
      console.log('BROWSER:', msg.text());
    }
  });
  
  // Capture network activity
  page.on('request', request => {
    if (request.url().includes('blob') || request.url().includes('upload') || request.url().includes('generate')) {
      console.log(`REQUEST: ${request.method()} ${request.url()}`);
    }
  });
  
  page.on('response', response => {
    if (response.url().includes('blob') || response.url().includes('upload') || response.url().includes('generate')) {
      console.log(`RESPONSE: ${response.status()} ${response.url()}`);
    }
  });
  
  try {
    console.log('🎬 Testing video upload functionality...');
    
    await page.goto('https://vid2scene-public-46m7iyzls-dpms-projects-8cd1083b.vercel.app/');
    console.log('✅ Page loaded');
    
    // Wait for initialization
    await page.waitForTimeout(3000);
    
    // Create a small test video file (dummy data)
    const testVideoContent = Buffer.from('dummy video content for testing');
    
    // Mock file selection (since we can't actually upload a real file easily)
    await page.evaluateHandle(() => {
      // Create a mock file
      const mockFile = new File(['dummy video content'], 'test-video.mp4', {
        type: 'video/mp4'
      });
      
      // Trigger the file selection logic
      const uploadSection = document.querySelector('.upload-section');
      if (uploadSection) {
        const event = new Event('change');
        Object.defineProperty(event, 'target', {
          value: { files: [mockFile] },
          enumerable: true
        });
        
        // Find the file input and trigger change
        const fileInput = document.querySelector('input[type="file"]');
        if (fileInput) {
          fileInput.dispatchEvent(event);
        }
      }
    });
    
    console.log('📁 Mock file selected');
    
    // Wait for file to be processed
    await page.waitForTimeout(2000);
    
    // Try to click the upload button
    const uploadButton = await page.locator('button:has-text("Start Gaussian Splatting")');
    if (await uploadButton.isVisible()) {
      console.log('🚀 Found upload button, clicking...');
      await uploadButton.click();
      
      // Wait for upload process to start
      await page.waitForTimeout(10000);
      
      console.log('📊 Upload process initiated');
    } else {
      console.log('❌ Upload button not found');
    }
    
    // Take screenshot
    await page.screenshot({ path: 'upload-test.png', fullPage: true });
    console.log('📸 Upload test screenshot saved');
    
  } catch (error) {
    console.error('❌ Upload test failed:', error);
  } finally {
    await page.waitForTimeout(5000);
    await browser.close();
  }
}

testUpload();
