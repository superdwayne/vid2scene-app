import { chromium } from 'playwright';

async function comprehensiveTest() {
  const browser = await chromium.launch({ 
    headless: false,
    slowMo: 2000 // Slow down to see what's happening
  });
  
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 }
  });
  
  const page = await context.newPage();
  
  // Capture all console logs
  const consoleLogs = [];
  page.on('console', msg => {
    const log = `[${msg.type()}] ${msg.text()}`;
    consoleLogs.push(log);
    console.log('BROWSER:', log);
  });
  
  // Capture all network requests
  const networkRequests = [];
  page.on('request', request => {
    networkRequests.push({
      url: request.url(),
      method: request.method(),
      headers: request.headers()
    });
    if (request.url().includes('vid2scene') || request.url().includes('/api/')) {
      console.log(`🌐 REQUEST: ${request.method()} ${request.url()}`);
    }
  });
  
  // Capture all network responses
  page.on('response', response => {
    if (response.url().includes('vid2scene') || response.url().includes('/api/')) {
      console.log(`📡 RESPONSE: ${response.status()} ${response.url()}`);
    }
  });
  
  try {
    console.log('🚀 Starting comprehensive test...');
    
    // Navigate to the app
    console.log('📍 Navigating to app...');
    const response = await page.goto('https://vid2scene-public-4qrx75y27-dpms-projects-8cd1083b.vercel.app/', {
      waitUntil: 'networkidle',
      timeout: 30000
    });
    
    console.log(`✅ Page loaded: ${response.status()} - ${page.url()}`);
    
    // Wait for the app to initialize
    await page.waitForTimeout(5000);
    
    // Check if API key is loaded
    const apiKeyLogs = consoleLogs.filter(log => log.includes('API key'));
    console.log('🔑 API Key logs:', apiKeyLogs);
    
    // Check for any errors in the jobs fetch
    const errorLogs = consoleLogs.filter(log => log.includes('Error') || log.includes('404') || log.includes('Failed'));
    console.log('❌ Error logs:', errorLogs);
    
    // Take screenshot of initial state
    await page.screenshot({ path: 'test-initial.png', fullPage: true });
    console.log('📸 Initial screenshot saved');
    
    // Test Manual Job Lookup
    console.log('🔍 Testing Manual Job Lookup...');
    
    // Find and fill the job ID input
    const jobIdInput = await page.locator('input[placeholder*="Job ID"]').first();
    if (await jobIdInput.isVisible()) {
      console.log('✅ Found job ID input field');
      await jobIdInput.fill('0ec076c8-3639-435b-a6b9-e3ee6dfcff91');
      console.log('📝 Entered job ID: 0ec076c8-3639-435b-a6b9-e3ee6dfcff91');
      
      // Click the view button
      const viewButton = await page.locator('button:has-text("View 3D Splat")').first();
      if (await viewButton.isVisible()) {
        console.log('🎯 Found View 3D Splat button, clicking...');
        await viewButton.click();
        
        // Wait for viewer to load
        console.log('⏳ Waiting for 3D viewer to load...');
        await page.waitForTimeout(10000); // Give it time to load
        
        // Check if viewer opened
        const viewerOverlay = await page.locator('.splat-viewer-overlay').first();
        const isViewerVisible = await viewerOverlay.isVisible().catch(() => false);
        
        console.log(`👁️ 3D Viewer visible: ${isViewerVisible}`);
        
        if (isViewerVisible) {
          // Check for canvas (3D rendering)
          const canvas = await page.locator('canvas').first();
          const hasCanvas = await canvas.isVisible().catch(() => false);
          console.log(`🎨 Canvas visible: ${hasCanvas}`);
          
          // Check for any viewer errors
          const viewerErrorLogs = consoleLogs.filter(log => 
            log.includes('viewer') || log.includes('PLY') || log.includes('splat')
          );
          console.log('🎮 Viewer logs:', viewerErrorLogs);
          
          // Take screenshot of viewer
          await page.screenshot({ path: 'test-viewer.png', fullPage: true });
          console.log('📸 Viewer screenshot saved');
          
          // Check for loading status
          const loadingStatus = await page.locator('.loading-status').textContent().catch(() => 'Not found');
          console.log(`📊 Loading status: ${loadingStatus}`);
          
        } else {
          console.log('❌ 3D Viewer did not appear');
        }
        
      } else {
        console.log('❌ View 3D Splat button not found');
      }
      
    } else {
      console.log('❌ Job ID input field not found');
    }
    
    // Test the jobs list API call
    console.log('📋 Checking jobs list functionality...');
    const jobsErrors = errorLogs.filter(log => log.includes('jobs'));
    if (jobsErrors.length > 0) {
      console.log('⚠️ Jobs list has errors:', jobsErrors);
    } else {
      console.log('✅ No jobs list errors detected');
    }
    
    // Summary
    console.log('\n🎯 TEST SUMMARY:');
    console.log(`✅ App loads: ${response.status() === 200}`);
    console.log(`✅ API key loaded: ${apiKeyLogs.length > 0}`);
    console.log(`✅ Manual lookup available: ${await page.locator('h2:has-text("Manual Job Lookup")').isVisible()}`);
    console.log(`⚠️ Jobs list errors: ${jobsErrors.length}`);
    console.log(`📊 Total console logs: ${consoleLogs.length}`);
    console.log(`🌐 Total network requests: ${networkRequests.length}`);
    
    // Print all API-related network activity
    const apiRequests = networkRequests.filter(req => 
      req.url.includes('/api/') || req.url.includes('vid2scene')
    );
    console.log('\n🔗 API Requests made:');
    apiRequests.forEach(req => {
      console.log(`  ${req.method} ${req.url}`);
    });
    
  } catch (error) {
    console.error('❌ Test failed:', error);
    await page.screenshot({ path: 'test-error.png', fullPage: true });
  } finally {
    console.log('⏳ Keeping browser open for 10 seconds for inspection...');
    await page.waitForTimeout(10000);
    await browser.close();
  }
}

comprehensiveTest();
