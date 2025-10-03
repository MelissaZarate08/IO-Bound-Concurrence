// utils/multipartParser.js
const { randomUUID } = require('crypto');
const fs = require('fs');
const path = require('path');

function parseContentType(header) {
  // header ejemplo: multipart/form-data; boundary=----WebKitFormBoundaryXYZ
  if (!header) return null;
  const m = header.split(';').map(s => s.trim());
  const boundaryPart = m.find(p => p.startsWith('boundary='));
  if (!boundaryPart) return null;
  return boundaryPart.replace('boundary=', '').replace(/^"|"$/g, '');
}

/**
 * parseSingleFile(req, uploadDir) -> Promise resolves { id, path, originalName, mimetype }
 * - Sólo soporta un único archivo en el campo "file".
 * - Parser por streaming: evita cargar todo en memoria.
 * - Limitaciones: no procesa múltiples archivos/form fields; pensado para la práctica.
 */
function parseSingleFile(req, uploadDir) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers['content-type'];
    const boundaryString = parseContentType(contentType);
    if (!boundaryString) return reject(new Error('Content-Type no es multipart/form-data con boundary'));

    const boundary = Buffer.from('--' + boundaryString);
    const boundaryLast = Buffer.from('--' + boundaryString + '--');

    let buffer = Buffer.alloc(0);
    let fileStream = null;
    let fileId = null;
    let filePath = null;
    let originalName = null;
    let mimetype = null;
    let finished = false;
    let headerParsed = false;

    // helper: safely write chunk to stream if exists
    function safeWrite(chunk) {
      if (fileStream && !fileStream.destroyed) {
        fileStream.write(chunk);
      }
    }

    req.on('data', chunk => {
      buffer = Buffer.concat([buffer, chunk]);

      // Keep processing loop: try find headers and boundaries
      while (true) {
        if (!headerParsed) {
          // find first boundary
          const idx = buffer.indexOf(boundary);
          if (idx === -1) {
            // not yet found; but avoid infinite growth: if buffer huge, keep last part
            if (buffer.length > 1e6) buffer = buffer.slice(-1e6);
            break;
          }
          // remove leading boundary and possible CRLF
          buffer = buffer.slice(idx + boundary.length);
          if (buffer.slice(0, 2).toString() === '\r\n') buffer = buffer.slice(2);

          // find header end (\r\n\r\n)
          const headerEnd = buffer.indexOf(Buffer.from('\r\n\r\n'));
          if (headerEnd === -1) {
            // wait more data
            break;
          }
          const headerPart = buffer.slice(0, headerEnd).toString('utf8');
          buffer = buffer.slice(headerEnd + 4); // consume header part

          // parse headers (Content-Disposition, Content-Type)
          const headerLines = headerPart.split('\r\n').map(l => l.trim());
          let disposition = headerLines.find(l => l.toLowerCase().startsWith('content-disposition'));
          let contentTypeLine = headerLines.find(l => l.toLowerCase().startsWith('content-type'));
          if (!disposition) return reject(new Error('No Content-Disposition en parte multipart'));
          // parse disposition: form-data; name="file"; filename="orig.jpg"
          const nameMatch = disposition.match(/name="([^"]+)"/i);
          const filenameMatch = disposition.match(/filename="([^"]+)"/i);
          const fieldName = nameMatch ? nameMatch[1] : null;
          const filename = filenameMatch ? filenameMatch[1] : null;

          if (!filename || fieldName !== 'file') {
            return reject(new Error('Se requiere un campo "file" con filename'));
          }

          originalName = filename;
          mimetype = contentTypeLine ? contentTypeLine.split(':')[1].trim() : 'application/octet-stream';

          // create file on disk
          fileId = randomUUID();
          const ext = path.extname(originalName) || '';
          filePath = path.resolve(uploadDir, fileId + ext);
          fileStream = fs.createWriteStream(filePath);
          headerParsed = true;

          // After headers parsed, continue to write body content if boundary present
        }

        // headerParsed === true => write data until boundary
        // find next boundary in buffer
        // boundary may be prefixed with \r\n
        const idxBoundaryCR = buffer.indexOf(Buffer.from('\r\n' + '--' + boundaryString));
        const idxBoundary = buffer.indexOf(boundary); // fallback
        let idxFound = -1;
        if (idxBoundaryCR !== -1) idxFound = idxBoundaryCR;
        else if (idxBoundary !== -1) idxFound = idxBoundary;
        // if not found, write safe part of buffer and keep tail to catch boundary across chunks
        if (idxFound === -1) {
          // keep last (boundary.length + 4) bytes to allow boundary spanning
          const reserve = boundary.length + 4;
          if (buffer.length > reserve) {
            const writePart = buffer.slice(0, buffer.length - reserve);
            safeWrite(writePart);
            buffer = buffer.slice(buffer.length - reserve);
          }
          break;
        } else {
          // If boundary found, write up to idxFound (but strip trailing \r\n if present)
          let contentPart = buffer.slice(0, idxFound);
          // strip trailing \r\n if present
          if (contentPart.length >= 2 && contentPart.slice(-2).toString() === '\r\n') {
            contentPart = contentPart.slice(0, -2);
          }
          safeWrite(contentPart);
          // close stream
          fileStream.end();
          // consume boundary from buffer
          buffer = buffer.slice(idxFound);
          // consume leading CRLF if present
          if (buffer.slice(0, 2).toString() === '\r\n') buffer = buffer.slice(2);
          // if next is boundary with -- (final), consume it properly later
          // We're done reading file part
          finished = true;
          // resolve after a tick to ensure file closed
          fileStream.on('close', () => {
            resolve({ id: fileId, path: filePath, originalName, mimetype });
          });
          return; // done
        }
      } // end while
    });

    req.on('end', () => {
      if (!finished) {
        // If stream ended but we didn't detect boundary (partial), treat buffer as content
        if (fileStream) {
          // write remaining
          if (buffer && buffer.length) {
            // strip final boundary markers if present
            // naive: remove trailing CRLF
            if (buffer.slice(-2).toString() === '\r\n') buffer = buffer.slice(0, -2);
            fileStream.write(buffer);
          }
          fileStream.end();
          fileStream.on('close', () => {
            resolve({ id: fileId, path: filePath, originalName, mimetype });
          });
        } else {
          reject(new Error('No se recibió parte de archivo válida'));
        }
      }
    });

    req.on('error', err => {
      if (fileStream) fileStream.destroy();
      reject(err);
    });
  });
}

module.exports = { parseSingleFile };
