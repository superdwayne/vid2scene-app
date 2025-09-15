const { chromium } = require('playwright');

async function testUpload() {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();
  
  // Listen to network requests for blob-upload
  const networkLogs = [];
  page.on('request', request => {
    if (request.url().includes('blob-upload')) {
      networkLogs.push({
        type: 'request',
        method: request.method(),
        url: request.url(),
        headers: request.headers()
      });
      console.log(`\n→ REQUEST: ${request.method()} ${request.url()}`);
    }
  });
  
  page.on('response', response => {
    if (response.url().includes('blob-upload')) {
      networkLogs.push({
        type: 'response',
        status: response.status(),
        url: response.url()
      });
      console.log(`← RESPONSE: ${response.status()} ${response.url()}`);
    }
  });
  
  // Listen to console logs
  page.on('console', msg => {
    const text = msg.text();
    if (text.includes('chunk') || text.includes('Finaliz') || text.includes('upload') || text.includes('ERROR')) {
      console.log(`CONSOLE: ${text}`);
    }
  });
  
  try {
    console.log('Opening app...');
    await page.goto('https://vid2scene-public-i1n634pvx-dpms-projects-8cd1083b.vercel.app');
    
    // Wait for page to load
    await page.waitForTimeout(3000);
    
    // Take a screenshot to see the actual UI
    await page.screenshot({ path: 'ui-state.png' });
    console.log('Screenshot saved as ui-state.png');
    
    // Look for any input fields
    const inputs = await page.locator('input').all();
    console.log(`Found ${inputs.length} input fields`);
    
    for (let i = 0; i < inputs.length; i++) {
      const input = inputs[i];
      const type = await input.getAttribute('type');
      const placeholder = await input.getAttribute('placeholder');
      const id = await input.getAttribute('id');
      console.log(`Input ${i}: type=${type}, placeholder=${placeholder}, id=${id}`);
    }
    
    // Look for buttons
    const buttons = await page.locator('button').all();
    console.log(`Found ${buttons.length} buttons`);
    
    for (let i = 0; i < buttons.length; i++) {
      const button = buttons[i];
      const text = await button.textContent();
      console.log(`Button ${i}: ${text}`);
    }
    
    console.log('\nNetwork logs captured:');
    console.log(JSON.stringify(networkLogs, null, 2));
    
  } catch (error) {
    console.error('Test failed:', error);
  } finally {
    await browser.close();
  }
}

testUpload().catch(console.error);
