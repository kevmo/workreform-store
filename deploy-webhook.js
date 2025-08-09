#!/usr/bin/env node

// Simple webhook server for Bitbucket -> Cloudflare deployment
// Run this on a small VPS or use a service like Pipedream/Zapier

const http = require('http');
const { exec } = require('child_process');
const crypto = require('crypto');

const SECRET = process.env.WEBHOOK_SECRET || 'your-secret-here';
const PORT = process.env.PORT || 3000;

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/deploy') {
    let body = '';
    
    req.on('data', chunk => body += chunk);
    
    req.on('end', () => {
      // Verify webhook if using secret
      const signature = req.headers['x-hub-signature'];
      if (signature) {
        const hash = crypto.createHmac('sha256', SECRET)
          .update(body)
          .digest('hex');
        
        if (signature !== `sha256=${hash}`) {
          res.writeHead(401);
          res.end('Unauthorized');
          return;
        }
      }
      
      const payload = JSON.parse(body);
      
      // Check if push to main branch
      if (payload.push && payload.push.changes) {
        const changes = payload.push.changes[0];
        if (changes.new.name === 'main') {
          console.log('Deploying to Cloudflare...');
          
          exec('git pull && npm run build && wrangler deploy', (error, stdout, stderr) => {
            if (error) {
              console.error(`Deploy failed: ${error}`);
              res.writeHead(500);
              res.end('Deploy failed');
              return;
            }
            
            console.log('Deploy successful!');
            console.log(stdout);
            
            res.writeHead(200);
            res.end('Deployed');
          });
        }
      }
    });
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.listen(PORT, () => {
  console.log(`Webhook server listening on port ${PORT}`);
});