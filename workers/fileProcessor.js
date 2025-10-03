// workers/fileProcessor.js
const { parentPort, workerData } = require('worker_threads');
const fs = require('fs');
const crypto = require('crypto');

async function procesar({ id, path: filePath, originalName, mimetype }) {
  return new Promise((resolve, reject) => {
    try {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(filePath);
      let size = 0;
      stream.on('data', chunk => {
        hash.update(chunk);
        size += chunk.length;
      });
      stream.on('end', () => {
        const sha = hash.digest('hex');
        resolve({ id, originalName, mimetype, size, sha256: sha, processedAt: new Date().toISOString() });
      });
      stream.on('error', err => reject(err));
    } catch (err) {
      reject(err);
    }
  });
}

procesar(workerData)
  .then(result => parentPort.postMessage({ ok: true, result }))
  .catch(err => parentPort.postMessage({ ok: false, error: err.message }));
