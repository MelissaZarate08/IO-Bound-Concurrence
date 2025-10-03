// server.js
const http = require('http');
const url = require('url');
const path = require('path');
const fs = require('fs');
const logger = require('./utils/logger');
const filesController = require('./controllers/files.controller');

// ensure storage dirs
const storageRoot = path.resolve(__dirname, 'storage');
const uploadsDir = path.resolve(storageRoot, 'uploads');
const metaDir = path.resolve(storageRoot, 'meta');

for (const d of [storageRoot, uploadsDir, metaDir]) {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
}

const PORT = process.env.PORT || 3000;

const server = http.createServer(async (req, res) => {
  try {
    const parsed = url.parse(req.url, true);
    const method = req.method.toUpperCase();
    const pathname = parsed.pathname;

    // Routing simple y explícito
    if (method === 'POST' && pathname === '/files/upload') {
      return filesController.uploadFile(req, res);
    }

    if (method === 'GET' && pathname.startsWith('/files/') && pathname.endsWith('/download')) {
      // /files/:id/download
      const id = pathname.split('/')[2];
      return filesController.downloadFile(req, res, id);
    }

    if (method === 'GET' && pathname.startsWith('/files/') && pathname.endsWith('/meta')) {
      const id = pathname.split('/')[2];
      return filesController.getMeta(req, res, id);
    }

    if (method === 'GET' && pathname.startsWith('/tasks/') && pathname.endsWith('/status')) {
      const id = pathname.split('/')[2];
      return filesController.getTaskStatus(req, res, id);
    }

    if (method === 'GET' && pathname === '/files') {
      return filesController.listFiles(req, res);
    }

    if (method === 'GET' && pathname === '/health') {
      return filesController.health(req, res);
    }

    // not found
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Ruta no encontrada' }));
  } catch (err) {
    logger.error('server error', err);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: err.message }));
  }
});

server.listen(PORT, () => {
  console.log(`Worker PID ${process.pid} escuchando en http://localhost:${PORT}`);
});
