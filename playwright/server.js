import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';

const PORT = process.env.PORT || 3000;
const SCREENSHOT_DIR = '/app/screenshots';
const SCREENSHOT_INTERVAL = parseInt(process.env.SCREENSHOT_INTERVAL || '5000', 10);

// Determine target URL based on environment
// In run mode: use frontend endpoint (services__frontend__http__0 or similar)
// In publish mode: use app endpoint (services__app__http__0 or similar)
function getTargetUrl() {
  // Check for frontend endpoint first (run mode)
  const frontendUrl = process.env.services__frontend__http__0 
    || process.env.FRONTEND_URL;
  
  // Fall back to app endpoint (publish mode)
  const appUrl = process.env.services__app__https__0 
    || process.env.services__app__http__0 
    || process.env.APP_URL;
  
  const targetUrl = frontendUrl || appUrl || 'http://localhost:8000';
  
  console.log(`Target URL: ${targetUrl}`);
  console.log(`Frontend URL env: ${frontendUrl || 'not set'}`);
  console.log(`App URL env: ${appUrl || 'not set'}`);
  
  return targetUrl;
}

// Ensure screenshot directory exists
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

let browser;
let latestScreenshot = null;
let screenshotError = null;
let screenshotCount = 0;

async function initBrowser() {
  browser = await chromium.launch({
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  console.log('Browser initialized');
}

async function takeScreenshot() {
  if (!browser) {
    await initBrowser();
  }

  const targetUrl = getTargetUrl();
  
  try {
    const page = await browser.newPage();
    await page.setViewportSize({ width: 1280, height: 720 });
    
    console.log(`Taking screenshot of ${targetUrl}...`);
    await page.goto(targetUrl, { waitUntil: 'networkidle', timeout: 30000 });
    
    const timestamp = Date.now();
    const screenshotPath = path.join(SCREENSHOT_DIR, `screenshot-${timestamp}.png`);
    
    await page.screenshot({ path: screenshotPath, fullPage: true });
    await page.close();
    
    // Clean up old screenshots (keep last 10)
    const files = fs.readdirSync(SCREENSHOT_DIR)
      .filter(f => f.endsWith('.png'))
      .sort()
      .reverse();
    
    for (const file of files.slice(10)) {
      fs.unlinkSync(path.join(SCREENSHOT_DIR, file));
    }
    
    latestScreenshot = screenshotPath;
    screenshotError = null;
    screenshotCount++;
    
    console.log(`Screenshot saved: ${screenshotPath} (total: ${screenshotCount})`);
  } catch (error) {
    screenshotError = error.message;
    console.error(`Screenshot error: ${error.message}`);
  }
}

// Start background screenshot loop
async function startScreenshotLoop() {
  console.log(`Starting screenshot loop (interval: ${SCREENSHOT_INTERVAL}ms)`);
  
  // Take initial screenshot after a short delay to allow services to start
  setTimeout(async () => {
    await takeScreenshot();
    
    // Then continue at regular intervals
    setInterval(takeScreenshot, SCREENSHOT_INTERVAL);
  }, 3000);
}

// Generate HTML page with screenshots
function generateScreenshotGallery() {
  const files = fs.existsSync(SCREENSHOT_DIR) 
    ? fs.readdirSync(SCREENSHOT_DIR).filter(f => f.endsWith('.png')).sort().reverse()
    : [];
  
  const screenshotHtml = files.length > 0 
    ? files.map((file, index) => {
        const timestamp = file.replace('screenshot-', '').replace('.png', '');
        const date = new Date(parseInt(timestamp, 10)).toLocaleString();
        return `
          <div class="screenshot-card">
            <div class="screenshot-header">
              <span class="screenshot-number">#${files.length - index}</span>
              <span class="screenshot-date">${date}</span>
            </div>
            <a href="/screenshots/${file}" target="_blank">
              <img src="/screenshots/${file}" alt="Screenshot ${index + 1}" loading="lazy" />
            </a>
          </div>
        `;
      }).join('')
    : '<p class="no-screenshots">No screenshots available yet. Screenshots are taken every ' + (SCREENSHOT_INTERVAL / 1000) + ' seconds.</p>';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="refresh" content="${Math.max(5, SCREENSHOT_INTERVAL / 1000)}">
  <title>Playwright Screenshot Gallery</title>
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
      background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
      min-height: 100vh;
      color: #e0e0e0;
      padding: 20px;
    }
    .container {
      max-width: 1400px;
      margin: 0 auto;
    }
    header {
      text-align: center;
      padding: 30px 0;
      border-bottom: 1px solid rgba(255,255,255,0.1);
      margin-bottom: 30px;
    }
    h1 {
      font-size: 2.5rem;
      background: linear-gradient(90deg, #667eea 0%, #764ba2 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
      margin-bottom: 10px;
    }
    .status-bar {
      display: flex;
      justify-content: center;
      gap: 30px;
      flex-wrap: wrap;
      margin-top: 15px;
      font-size: 0.9rem;
      color: #a0a0a0;
    }
    .status-item {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #4ade80;
      animation: pulse 2s infinite;
    }
    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.5; }
    }
    .gallery {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(400px, 1fr));
      gap: 25px;
    }
    .screenshot-card {
      background: rgba(255,255,255,0.05);
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid rgba(255,255,255,0.1);
      transition: transform 0.2s, box-shadow 0.2s;
    }
    .screenshot-card:hover {
      transform: translateY(-5px);
      box-shadow: 0 10px 40px rgba(0,0,0,0.3);
    }
    .screenshot-header {
      padding: 12px 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: rgba(0,0,0,0.2);
    }
    .screenshot-number {
      font-weight: 600;
      color: #667eea;
    }
    .screenshot-date {
      font-size: 0.85rem;
      color: #888;
    }
    .screenshot-card img {
      width: 100%;
      height: auto;
      display: block;
      cursor: pointer;
      transition: opacity 0.2s;
    }
    .screenshot-card img:hover {
      opacity: 0.9;
    }
    .no-screenshots {
      text-align: center;
      padding: 60px 20px;
      color: #888;
      font-size: 1.1rem;
      grid-column: 1 / -1;
    }
    .actions {
      display: flex;
      justify-content: center;
      gap: 15px;
      margin-top: 20px;
    }
    .btn {
      padding: 10px 24px;
      border: none;
      border-radius: 8px;
      font-size: 0.9rem;
      cursor: pointer;
      transition: all 0.2s;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .btn-primary {
      background: linear-gradient(90deg, #667eea 0%, #764ba2 100%);
      color: white;
    }
    .btn-primary:hover {
      opacity: 0.9;
      transform: translateY(-2px);
    }
    .btn-secondary {
      background: rgba(255,255,255,0.1);
      color: #e0e0e0;
    }
    .btn-secondary:hover {
      background: rgba(255,255,255,0.15);
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>Playwright Screenshot Gallery</h1>
      <div class="status-bar">
        <div class="status-item">
          <span class="status-dot"></span>
          <span>Auto-refreshing</span>
        </div>
        <div class="status-item">
          <span>Target: ${getTargetUrl()}</span>
        </div>
        <div class="status-item">
          <span>Total captures: ${screenshotCount}</span>
        </div>
        <div class="status-item">
          <span>Interval: ${SCREENSHOT_INTERVAL / 1000}s</span>
        </div>
      </div>
      <div class="actions">
        <a href="/take" class="btn btn-primary" onclick="event.preventDefault(); fetch('/take').then(() => location.reload());">
          📸 Take Screenshot Now
        </a>
        <a href="/status" class="btn btn-secondary">
          📊 JSON Status
        </a>
      </div>
    </header>
    <div class="gallery">
      ${screenshotHtml}
    </div>
  </div>
</body>
</html>`;
}

// Check if request is from a browser
function isBrowserRequest(req) {
  const accept = req.headers['accept'] || '';
  return accept.includes('text/html');
}

// HTTP Server
const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  
  if (url.pathname === '/') {
    if (isBrowserRequest(req)) {
      // Serve HTML gallery for browser requests
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(generateScreenshotGallery());
    } else {
      // Serve JSON for API/curl requests
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        status: 'running',
        targetUrl: getTargetUrl(),
        screenshotCount,
        latestScreenshot: latestScreenshot ? path.basename(latestScreenshot) : null,
        error: screenshotError,
        interval: SCREENSHOT_INTERVAL
      }, null, 2));
    }
    
  } else if (url.pathname === '/status') {
    // Status endpoint always returns JSON
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'running',
      targetUrl: getTargetUrl(),
      screenshotCount,
      latestScreenshot: latestScreenshot ? path.basename(latestScreenshot) : null,
      error: screenshotError,
      interval: SCREENSHOT_INTERVAL
    }, null, 2));
    
  } else if (url.pathname === '/screenshot' || url.pathname === '/latest') {
    // Serve latest screenshot
    if (latestScreenshot && fs.existsSync(latestScreenshot)) {
      res.writeHead(200, { 
        'Content-Type': 'image/png',
        'Cache-Control': 'no-cache'
      });
      fs.createReadStream(latestScreenshot).pipe(res);
    } else {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ 
        error: 'No screenshot available yet',
        screenshotError 
      }));
    }
    
  } else if (url.pathname === '/take') {
    // Force take a new screenshot
    takeScreenshot().then(() => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ 
        success: true, 
        screenshot: latestScreenshot ? path.basename(latestScreenshot) : null 
      }));
    }).catch(err => {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    });
    
  } else if (url.pathname === '/list') {
    // List all screenshots
    const files = fs.existsSync(SCREENSHOT_DIR) 
      ? fs.readdirSync(SCREENSHOT_DIR).filter(f => f.endsWith('.png')).sort().reverse()
      : [];
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ screenshots: files }));
    
  } else if (url.pathname.startsWith('/screenshots/')) {
    // Serve specific screenshot by name
    const filename = path.basename(url.pathname);
    const filepath = path.join(SCREENSHOT_DIR, filename);
    
    if (fs.existsSync(filepath) && filename.endsWith('.png')) {
      res.writeHead(200, { 'Content-Type': 'image/png' });
      fs.createReadStream(filepath).pipe(res);
    } else {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Screenshot not found' }));
    }
    
  } else if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('OK');
    
  } else {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  }
});

server.listen(PORT, () => {
  console.log(`Screenshot server listening on port ${PORT}`);
  console.log(`Endpoints:`);
  console.log(`  GET /          - HTML gallery (browser) or JSON status (API)`);
  console.log(`  GET /status    - Server status and info (JSON)`);
  console.log(`  GET /screenshot - Latest screenshot (PNG)`);
  console.log(`  GET /take      - Force take new screenshot`);
  console.log(`  GET /list      - List all screenshots`);
  console.log(`  GET /health    - Health check`);
  
  startScreenshotLoop();
});
