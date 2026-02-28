/**
 * SprintPulse Jira Proxy Server
 * 
 * A localhost-only CORS proxy for Jira Cloud API calls.
 * Binds exclusively to 127.0.0.1 for security - not network accessible.
 * 
 * Usage: node jira-proxy.js
 * Listens on: http://127.0.0.1:3001
 */

const http = require('http');
const https = require('https');

const PORT = 3001;
const HOST = '127.0.0.1'; // Localhost only - security requirement

// CORS headers for local development
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Jira-Domain, X-Jira-Email, X-Jira-Token',
  'Access-Control-Max-Age': '86400',
};

/**
 * Forward request to Jira Cloud API with Basic Auth
 */
function forwardToJira(req, res, jiraDomain, jiraEmail, jiraToken, path) {
  // Build Basic Auth header
  const authString = Buffer.from(`${jiraEmail}:${jiraToken}`).toString('base64');
  
  const options = {
    hostname: `${jiraDomain}.atlassian.net`,
    port: 443,
    path: path,
    method: req.method,
    headers: {
      'Authorization': `Basic ${authString}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
  };

  const jiraReq = https.request(options, (jiraRes) => {
    // Forward status code
    res.writeHead(jiraRes.statusCode, {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
    });

    // Stream response body
    jiraRes.pipe(res);
  });

  jiraReq.on('error', (error) => {
    console.error('Jira API Error:', error.message);
    res.writeHead(502, { ...CORS_HEADERS, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ 
      error: 'Failed to connect to Jira API',
      message: error.message 
    }));
  });

  // Forward request body if present
  if (req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      jiraReq.write(body);
      jiraReq.end();
    });
  } else {
    jiraReq.end();
  }
}

/**
 * Main request handler
 */
function handleRequest(req, res) {
  const url = new URL(req.url, `http://${HOST}:${PORT}`);
  
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }

  // Health check endpoint
  if (url.pathname === '/health') {
    res.writeHead(200, { ...CORS_HEADERS, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', timestamp: new Date().toISOString() }));
    return;
  }

  // Jira API proxy endpoint
  if (url.pathname.startsWith('/jira/')) {
    const jiraDomain = req.headers['x-jira-domain'];
    const jiraEmail = req.headers['x-jira-email'];
    const jiraToken = req.headers['x-jira-token'];

    // Validate required headers
    if (!jiraDomain || !jiraEmail || !jiraToken) {
      res.writeHead(400, { ...CORS_HEADERS, 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: 'Missing required headers',
        required: ['X-Jira-Domain', 'X-Jira-Email', 'X-Jira-Token']
      }));
      return;
    }

    // Extract Jira API path
    const jiraPath = url.pathname.replace('/jira', '') + url.search;
    
    console.log(`[${new Date().toISOString()}] ${req.method} ${jiraDomain}.atlassian.net${jiraPath}`);
    
    forwardToJira(req, res, jiraDomain, jiraEmail, jiraToken, jiraPath);
    return;
  }

  // 404 for unknown routes
  res.writeHead(404, { ...CORS_HEADERS, 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
}

// Create and start server
const server = http.createServer(handleRequest);

server.listen(PORT, HOST, () => {
  console.log('');
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║           SprintPulse Jira Proxy Server v1.0.0              ║');
  console.log('╠══════════════════════════════════════════════════════════════╣');
  console.log(`║  Listening on: http://${HOST}:${PORT}                         ║`);
  console.log('║  Security: Localhost-only (not network accessible)          ║');
  console.log('╠══════════════════════════════════════════════════════════════╣');
  console.log('║  Endpoints:                                                  ║');
  console.log('║    GET  /health     - Health check                          ║');
  console.log('║    GET  /jira/*     - Forward to Jira API                   ║');
  console.log('║    POST /jira/*     - Forward to Jira API                   ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
  console.log('');
  console.log('Press Ctrl+C to stop the server');
  console.log('');
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\nShutting down proxy server...');
  server.close(() => {
    console.log('Proxy server stopped');
    process.exit(0);
  });
});

process.on('SIGTERM', () => {
  server.close(() => process.exit(0));
});
