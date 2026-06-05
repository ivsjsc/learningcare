#!/usr/bin/env node
/**
 * Simple dev server for Zalo Mini App
 * Serves static files and opens in browser
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const ROOT_DIR = __dirname;

const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.zml': 'text/xml',  // ZML is XML-based
  '.zss': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
};

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

function serveFile(res, filePath) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('File not found');
      return;
    }

    const mimeType = getMimeType(filePath);
    res.writeHead(200, { 'Content-Type': mimeType });
    res.end(data);
  });
}

function handleRequest(req, res) {
  let filePath = path.join(ROOT_DIR, req.url === '/' ? 'index.html' : req.url);
  
  // Remove query string
  filePath = filePath.split('?')[0];

  // Check if file exists
  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      // Try appending .html
      if (!path.extname(filePath)) {
        filePath += '.html';
      }
      
      fs.stat(filePath, (err, stats) => {
        if (err || !stats.isFile()) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not found');
          return;
        }
        serveFile(res, filePath);
      });
      return;
    }
    
    serveFile(res, filePath);
  });
}

const server = http.createServer(handleRequest);

server.listen(PORT, () => {
  console.log(`\n LearningCare Mini App Dev Server\n`);
  console.log(` Local: http://localhost:${PORT}`);
  console.log(`\n Files:`);
  console.log(` - app.js`);
  console.log(` - app.json`);
  console.log(` - app.zml`);
  console.log(` - pages/*\n`);
  console.log(` Note: This is a static file server.`);
  console.log(` For full preview, upload to Zalo Developer Console.\n`);
  console.log(` Press Ctrl+C to stop\n`);
});
