import { chromium } from 'playwright';

async function testVid2SceneApp() {
  const browser = await chromium.launch({ 
    headless: false, // Show the browser for visual feedback
    slowMo: 1000 // Slow down operations for better visibility
  });
  
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 }
  });
  
  const page = await context.newPage();
  
  // Enable console logging
  page.on('console', msg => console.log('Browser Console:', msg.text()));
  page.on('response', response => {
    if (!response.url().includes('vercel.app') && !response.url().includes('vid2scene.com')) return;
    console.log(`Response: ${response.status()} ${response.url()}`);
  });
  
  try {
    console.log('🚀 Navigating to deployed app...');
    await page.goto('https://vid2scene-f9g8bhnjl-dpms-projects-8cd1083b.vercel.app/');
    
    // Wait for the page to load
    await page.waitForSelector('h1', { timeout: 10000 });
    console.log('✅ Page loaded successfully');
    
    // Take a screenshot of the initial state
    await page.screenshot({ path: 'app-loaded.png', fullPage: true });
    console.log('📸 Screenshot saved: app-loaded.png');
    
    // Check if API key is auto-loaded
    console.log('🔑 Checking if API key is auto-loaded...');
    await page.waitForTimeout(3000); // Wait for API calls to complete
    
    // Look for the manual job lookup section
    console.log('🔍 Looking for Manual Job Lookup section...');
    const manualLookupSection = await page.$('h2:has-text("Manual Job Lookup")');
    if (manualLookupSection) {
      console.log('✅ Found Manual Job Lookup section');
      
      // Enter the job ID
      const jobIdInput = await page.$('input[placeholder*="Job ID"]');
      if (jobIdInput) {
        console.log('📝 Entering job ID: 0ec076c8-3639-435b-a6b9-e3ee6dfcff91');
        await jobIdInput.fill('0ec076c8-3639-435b-a6b9-e3ee6dfcff91');
        
        // Click the "View 3D Splat" button
        const viewButton = await page.$('button:has-text("View 3D Splat")');
        if (viewButton) {
          console.log('🎯 Clicking View 3D Splat button...');
          await viewButton.click();
          
          // Wait for the 3D viewer to appear
          console.log('⏳ Waiting for 3D viewer to load...');
          try {
            await page.waitForSelector('.splat-viewer-overlay', { timeout: 15000 });
            console.log('✅ 3D Viewer overlay appeared!');
            
            // Wait a bit for the 3D scene to load
            await page.waitForTimeout(5000);
            
            // Take a screenshot of the 3D viewer
            await page.screenshot({ path: 'splat-viewer.png', fullPage: true });
            console.log('📸 3D Viewer screenshot saved: splat-viewer.png');
            
            // Check for any error messages in the viewer
            const errorElement = await page.$('.error, .alert-error, [class*="error"]');
            if (errorElement) {
              const errorText = await errorElement.textContent();
              console.log('❌ Error in viewer:', errorText);
            } else {
              console.log('✅ No visible errors in 3D viewer');
            }
            
            // Check if canvas element exists (indicates 3D rendering)
            const canvas = await page.$('canvas');
            if (canvas) {
              console.log('✅ Found canvas element - 3D rendering likely working');
            } else {
              console.log('⚠️ No canvas element found');
            }
            
          } catch (error) {
            console.log('❌ 3D Viewer did not load within timeout:', error.message);
          }
          
        } else {
          console.log('❌ Could not find View 3D Splat button');
        }
      } else {
        console.log('❌ Could not find job ID input field');
      }
    } else {
      console.log('❌ Could not find Manual Job Lookup section');
    }
    
    // Check the "Your Splat Collection" section
    console.log('📚 Checking Your Splat Collection section...');
    const splatCollection = await page.$('h2:has-text("Your Splat Collection")');
    if (splatCollection) {
      console.log('✅ Found Your Splat Collection section');
      
      // Wait for potential jobs to load
      await page.waitForTimeout(3000);
      
      // Check for error messages
      const errorInCollection = await page.$('.error, .alert-error, [class*="error"]');
      if (errorInCollection) {
        const errorText = await errorInCollection.textContent();
        console.log('❌ Error in collection:', errorText);
      } else {
        console.log('✅ No errors in Your Splat Collection');
      }
      
      // Check for job items
      const jobItems = await page.$$('.job-item, .splat-item, [class*="job"], [class*="splat"]');
      console.log(`📊 Found ${jobItems.length} job items in collection`);
    }
    
    // Take a final screenshot
    await page.screenshot({ path: 'final-state.png', fullPage: true });
    console.log('📸 Final screenshot saved: final-state.png');
    
    console.log('✅ Test completed successfully!');
    
  } catch (error) {
    console.error('❌ Test failed:', error);
    await page.screenshot({ path: 'error-state.png', fullPage: true });
    console.log('📸 Error screenshot saved: error-state.png');
  } finally {
    // Keep browser open for a moment to see results
    console.log('⏳ Keeping browser open for 10 seconds for manual inspection...');
    await page.waitForTimeout(10000);
    await browser.close();
  }
}

testVid2SceneApp();
