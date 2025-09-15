import { chromium } from 'playwright';

async function testAppAccess() {
  const browser = await chromium.launch({ 
    headless: true
  });
  
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 }
  });
  
  const page = await context.newPage();
  
  try {
    console.log('🌐 Testing app access...');
    
    // Try to access the app directly
    const response = await page.goto('https://vid2scene-public-fu6m0vydn-dpms-projects-8cd1083b.vercel.app/', {
      waitUntil: 'networkidle',
      timeout: 30000
    });
    
    console.log(`📊 Response status: ${response.status()}`);
    console.log(`📍 Final URL: ${page.url()}`);
    
    // Check if we're on the right page
    const title = await page.title();
    console.log(`📄 Page title: ${title}`);
    
    // Take screenshot
    await page.screenshot({ path: 'access-test.png', fullPage: true });
    console.log('📸 Screenshot saved: access-test.png');
    
    // Check for specific content
    const hasHeader = await page.$('h1') !== null;
    const hasManualLookup = await page.locator('text=Manual Job Lookup').count() > 0;
    const hasSplatCollection = await page.locator('text=Your Splat Collection').count() > 0;
    
    console.log(`✅ Has header: ${hasHeader}`);
    console.log(`🔍 Has Manual Job Lookup: ${hasManualLookup}`);
    console.log(`📚 Has Splat Collection: ${hasSplatCollection}`);
    
    if (hasManualLookup) {
      console.log('🎯 App is accessible and loaded correctly!');
      
      // Try to enter the job ID
      await page.fill('input[placeholder*="Job ID"]', '0ec076c8-3639-435b-a6b9-e3ee6dfcff91');
      console.log('📝 Entered job ID');
      
      // Click the view button
      await page.click('button:has-text("View 3D Splat")');
      console.log('🎯 Clicked View 3D Splat button');
      
      // Wait for viewer to potentially appear
      await page.waitForTimeout(5000);
      
      // Check for viewer
      const viewerVisible = await page.locator('.splat-viewer-overlay').isVisible().catch(() => false);
      console.log(`👁️ 3D Viewer visible: ${viewerVisible}`);
      
      await page.screenshot({ path: 'with-viewer.png', fullPage: true });
      console.log('📸 Final screenshot saved: with-viewer.png');
    }
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    await page.screenshot({ path: 'error.png', fullPage: true });
  } finally {
    await browser.close();
  }
}

testAppAccess();
