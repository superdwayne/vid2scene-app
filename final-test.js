import { chromium } from 'playwright';

async function finalTest() {
  const browser = await chromium.launch({ 
    headless: false,
    slowMo: 1000
  });
  
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 }
  });
  
  const page = await context.newPage();
  
  page.on('console', msg => {
    if (msg.text().includes('API') || msg.text().includes('PLY') || msg.text().includes('job')) {
      console.log('BROWSER:', msg.text());
    }
  });
  
  page.on('response', response => {
    if (response.url().includes('/api/')) {
      console.log(`API: ${response.status()} ${response.url()}`);
    }
  });
  
  try {
    console.log('🎯 FINAL TEST: Job ID 0ec076c8-3639-435b-a6b9-e3ee6dfcff91');
    
    await page.goto('https://vid2scene-public-4qrx75y27-dpms-projects-8cd1083b.vercel.app/');
    console.log('✅ Page loaded');
    
    // Wait for initialization
    await page.waitForTimeout(3000);
    
    // Enter job ID
    await page.fill('input[placeholder*="Job ID"]', '0ec076c8-3639-435b-a6b9-e3ee6dfcff91');
    console.log('📝 Entered job ID');
    
    // Click view button
    await page.click('button:has-text("View 3D Splat")');
    console.log('🎯 Clicked View button');
    
    // Wait for viewer
    await page.waitForTimeout(15000);
    
    const isViewerVisible = await page.locator('.splat-viewer-overlay').isVisible().catch(() => false);
    const hasCanvas = await page.locator('canvas').isVisible().catch(() => false);
    
    console.log(`👁️ Viewer visible: ${isViewerVisible}`);
    console.log(`🎨 Canvas visible: ${hasCanvas}`);
    
    await page.screenshot({ path: 'final-success.png', fullPage: true });
    console.log('📸 Success screenshot saved');
    
    console.log('🎉 TEST COMPLETE!');
    
  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await page.waitForTimeout(5000);
    await browser.close();
  }
}

finalTest();
