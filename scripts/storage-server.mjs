import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const PORT = 9199;
const HOST = '127.0.0.1';
const storageDir = path.join(process.cwd(), 'public', 'storage_emulator');
if (!fs.existsSync(storageDir)) fs.mkdirSync(storageDir, { recursive: true });

function getSafeFile(name) {
  let decoded = name;
  while (decoded.includes('%')) {
    try { decoded = decodeURIComponent(decoded); } catch (e) { break; }
  }
  const hash = crypto.createHash('md5').update(decoded).digest('hex');
  return path.join(storageDir, hash);
}

const server = http.createServer(async (req, res) => {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Expose-Headers', 'X-Goog-Upload-URL, Content-Range, Location, ETag');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);

  try {
    // 1. Upload start or simple media upload: POST /v0/b/:bucket/o?name=...
    if (req.method === 'POST' && url.pathname.includes('/o') && !url.searchParams.has('upload_id')) {
      const contentType = req.headers['content-type'] || '';

      // Case A0: Direct media upload (uploadType=media)
      if (url.searchParams.get('uploadType') === 'media') {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const fileBuffer = Buffer.concat(chunks);

        const rawName = url.searchParams.get('name') || 'unnamed';
        let decodedName = rawName;
        try { decodedName = decodeURIComponent(rawName); } catch (e) {}

        const fileBase = getSafeFile(decodedName);
        fs.writeFileSync(fileBase, fileBuffer);

        const token = 'token_' + Date.now() + '_' + Math.random().toString(36).substring(7);
        const meta = {
          name: decodedName,
          bucket: 'synapseos-2cc86.firebasestorage.app',
          contentType: contentType || 'image/jpeg',
          size: fileBuffer.length.toString(),
          downloadTokens: token
        };
        fs.writeFileSync(fileBase + '.meta.json', JSON.stringify(meta));

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(meta));
        return;
      }

      // Case A: Multipart upload (web SDK uploadBytesResumable default)
      if (contentType.includes('multipart/related')) {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const body = Buffer.concat(chunks);

        const rawName = url.searchParams.get('name') || 'unnamed';
        let decodedName = rawName;
        try { decodedName = decodeURIComponent(rawName); } catch (e) {}

        let fileBuffer = body;
        let actualType = 'image/jpeg';

        const boundaryMatch = contentType.match(/boundary=(.+)$/);
        if (boundaryMatch) {
          const boundary = boundaryMatch[1];
          const parts = body.toString('binary').split('--' + boundary);
          for (const part of parts) {
            if (part.includes('Content-Type:')) {
              const typeMatch = part.match(/Content-Type:\s*([^\r\n]+)/i);
              if (typeMatch && !typeMatch[1].includes('application/json')) {
                actualType = typeMatch[1].trim();
                const headerEnd = part.indexOf('\r\n\r\n');
                if (headerEnd !== -1) {
                  const binaryData = part.substring(headerEnd + 4).replace(/\r\n$/, '');
                  fileBuffer = Buffer.from(binaryData, 'binary');
                  break;
                }
              }
            }
          }
        }

        const fileBase = getSafeFile(decodedName);
        fs.writeFileSync(fileBase, fileBuffer);

        const token = 'token_' + Date.now() + '_' + Math.random().toString(36).substring(7);
        const meta = {
          name: decodedName,
          bucket: 'synapseos-2cc86.firebasestorage.app',
          contentType: actualType,
          size: fileBuffer.length.toString(),
          downloadTokens: token
        };
        fs.writeFileSync(fileBase + '.meta.json', JSON.stringify(meta));

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(meta));
        return;
      }

      // Case B: Standard Resumable protocol (returns X-Goog-Upload-URL)
      const rawName = url.searchParams.get('name') || 'unnamed';
      const uploadId = 'up_' + Date.now() + '_' + Math.random().toString(36).substring(7);
      const uploadUrl = `http://${HOST}:${PORT}${url.pathname}?upload_id=${uploadId}&name=${encodeURIComponent(rawName)}`;
      res.setHeader('X-Goog-Upload-URL', uploadUrl);
      res.setHeader('Location', uploadUrl);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ upload_id: uploadId }));
      return;
    }

    // 2. Resumable upload chunk/finalize: PUT or POST with upload_id
    if ((req.method === 'PUT' || req.method === 'POST') && url.searchParams.has('upload_id')) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const buffer = Buffer.concat(chunks);

      const rawName = url.searchParams.get('name') || 'unnamed';
      let decodedName = rawName;
      try { decodedName = decodeURIComponent(rawName); } catch (e) {}

      const fileBase = getSafeFile(decodedName);
      fs.writeFileSync(fileBase, buffer);

      const token = 'token_' + Date.now() + '_' + Math.random().toString(36).substring(7);
      const meta = {
        name: decodedName,
        bucket: 'synapseos-2cc86.firebasestorage.app',
        contentType: req.headers['content-type'] || 'image/jpeg',
        size: buffer.length.toString(),
        downloadTokens: token
      };
      fs.writeFileSync(fileBase + '.meta.json', JSON.stringify(meta));

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(meta));
      return;
    }

    // 3. Get object / download / metadata: GET /v0/b/:bucket/o/:name
    if (req.method === 'GET' && url.pathname.includes('/o/')) {
      const encodedName = url.pathname.split('/o/')[1];
      let decodedName = encodedName;
      try { decodedName = decodeURIComponent(encodedName); } catch (e) {}
      const fileBase = getSafeFile(decodedName);

      if (!fs.existsSync(fileBase)) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { code: 404, message: 'Object not found' } }));
        return;
      }

      const meta = fs.existsSync(fileBase + '.meta.json') 
        ? JSON.parse(fs.readFileSync(fileBase + '.meta.json', 'utf8'))
        : { contentType: 'image/jpeg', downloadTokens: 'token_' + Date.now() };

      // If alt=media, stream file bytes
      if (url.searchParams.get('alt') === 'media') {
        const stat = fs.statSync(fileBase);
        res.writeHead(200, { 
          'Content-Type': meta.contentType || 'image/jpeg', 
          'Content-Length': stat.size,
          'Cache-Control': 'public, max-age=31536000, immutable'
        });
        fs.createReadStream(fileBase).pipe(res);
        return;
      }

      // Otherwise serve metadata for getMetadata / getDownloadURL
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(meta));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { code: 404, message: 'Not found' } }));
  } catch (err) {
    console.error('[STORAGE SERVER ERROR]', err);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { code: 500, message: err.message } }));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[STORAGE SERVER] Firebase Storage Emulator active on http://${HOST}:${PORT}`);
});
