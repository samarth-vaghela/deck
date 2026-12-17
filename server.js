const http = require('http');
const fs   = require('fs');
const path = require('path');

const PORT       = 3000;
const NOTES_FILE = path.join(__dirname, 'notes.json');

// Ensure notes.json exists
if (!fs.existsSync(NOTES_FILE)) {
  fs.writeFileSync(NOTES_FILE, '{}', 'utf8');
}

const MIME = {
  '.html': 'text/html',
  '.css':  'text/css',
  '.js':   'application/javascript',
  '.json': 'application/json',
};

const server = http.createServer((req, res) => {
  // ── API: read notes ──
  if (req.method === 'GET' && req.url === '/api/notes') {
    const data = fs.readFileSync(NOTES_FILE, 'utf8');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(data);
    return;
  }

  // ── API: write notes ──
  if (req.method === 'POST' && req.url === '/api/notes') {
    let body = '';
    req.on('data', chunk => (body += chunk));
    req.on('end', () => {
      fs.writeFileSync(NOTES_FILE, body, 'utf8');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
    });
    return;
  }

  // ── Static file serving ──
  let filePath = req.url === '/' ? '/index.html' : req.url;
  filePath = path.join(__dirname, filePath);
  const ext = path.extname(filePath);

  if (fs.existsSync(filePath) && !fs.statSync(filePath).isDirectory()) {
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'text/plain' });
    res.end(fs.readFileSync(filePath));
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.listen(PORT, () => {
  console.log(`\n  ♠  Deck app running at http://localhost:${PORT}\n`);
});
