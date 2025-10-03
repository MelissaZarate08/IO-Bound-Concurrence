// utils/metaStore.js
const fs = require('fs').promises;
const path = require('path');

const metaDir = path.resolve(__dirname, '..', 'storage', 'meta');

async function metaPath(id) {
  return path.resolve(metaDir, `${id}.json`);
}

async function saveMeta(id, data) {
  const p = await metaPath(id);
  await fs.writeFile(p, JSON.stringify(data, null, 2), 'utf8');
}

async function readMeta(id) {
  const p = await metaPath(id);
  try {
    const raw = await fs.readFile(p, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    return null;
  }
}

async function updateMetaField(id, fields) {
  const p = await metaPath(id);
  try {
    const raw = await fs.readFile(p, 'utf8');
    const obj = JSON.parse(raw);
    const merged = { ...obj, ...fields };
    await fs.writeFile(p, JSON.stringify(merged, null, 2), 'utf8');
    return merged;
  } catch (err) {
    return null;
  }
}

async function listAllMeta() {
  const files = await fs.readdir(metaDir);
  const res = [];
  for (const f of files) {
    if (!f.endsWith('.json')) continue;
    const raw = await fs.readFile(path.resolve(metaDir, f), 'utf8');
    res.push(JSON.parse(raw));
  }
  res.sort((a,b) => (a.uploadedAt && b.uploadedAt) ? new Date(b.uploadedAt) - new Date(a.uploadedAt) : 0);
  return res;
}

module.exports = {
  saveMeta, readMeta, updateMetaField, listAllMeta
};
