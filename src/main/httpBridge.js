const http = require('http');
const WebSocket = require('ws');
const mpris = require('./mpris');

class HTTPBridge {
  constructor(port = 16123) {
    this.port = port;
    this.server = null;
    this.wss = null;
    this.init();
  }

  init() {
    this.server = http.createServer((req, res) => {
      // Enable CORS
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      if (req.method === 'POST' && req.url === '/ytm/update') {
        let body = '';
        req.on('data', chunk => (body += chunk));
        req.on('end', () => {
          try {
            const data = JSON.parse(body);
            mpris.updateFromBridge(data);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: 'ok' }));
          } catch (e) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Invalid JSON' }));
          }
        });
        return;
      }

      if (req.method === 'GET' && req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'running', bridge: 'YouTube Music Linux Lyrics Bridge' }));
        return;
      }

      res.writeHead(404);
      res.end('Not Found');
    });

    this.wss = new WebSocket.Server({ server: this.server });
    this.wss.on('connection', ws => {
      ws.on('message', message => {
        try {
          const data = JSON.parse(message.toString());
          mpris.updateFromBridge(data);
        } catch (e) {
          // Ignore
        }
      });
    });

    this.server.listen(this.port, '127.0.0.1', () => {
      console.log(`YouTube Music HTTP/WebSocket Bridge running on http://127.0.0.1:${this.port}`);
    });

    this.server.on('error', err => {
      console.warn(`Bridge server failed to bind on port ${this.port}:`, err.message);
    });
  }

  destroy() {
    if (this.wss) this.wss.close();
    if (this.server) this.server.close();
  }
}

module.exports = HTTPBridge;
