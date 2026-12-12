// In-memory stand-ins for the Apps Script services Code.js uses, so the whole
// router can run in Node. Only what Code.js needs is implemented.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function fakeSheet(name) {
  let rows = [];
  const width = () => Math.max(0, ...rows.map(r => r.length));
  const sheet = {
    getName: () => name,
    getLastRow: () => rows.length,
    getLastColumn: () => width(),
    getDataRange: () => sheet.getRange(1, 1, Math.max(rows.length, 1), Math.max(width(), 1)),
    getRange(r, c, nr = 1, nc = 1) {
      return {
        getValues: () => Array.from({ length: nr }, (_, i) =>
          Array.from({ length: nc }, (_, j) => ((rows[r - 1 + i] || [])[c - 1 + j] ?? ''))),
        setValues(vals) {
          vals.forEach((row, i) => row.forEach((v, j) => {
            while (rows.length < r + i) rows.push([]);
            rows[r - 1 + i][c - 1 + j] = v;
          }));
          return this;
        },
        setValue(v) { return this.setValues([[v]]); },
        setNumberFormat() { return this; },
        setFontWeight() { return this; },
      };
    },
    appendRow(vals) { rows.push(vals.slice()); },
    setFrozenRows() {},
    _rows: () => rows,
  };
  return sheet;
}

function createContext() {
  const sheets = {};
  const props = {};
  const cache = {};
  const files = {};
  const spreadsheet = {
    getId: () => 'sheet1',
    getUrl: () => 'https://example/sheet1',
    getSheetByName: (n) => sheets[n] || null,
    insertSheet: (n) => (sheets[n] = fakeSheet(n)),
    getSheets: () => Object.values(sheets),
    deleteSheet: (s) => { delete sheets[s.getName()]; },
    setSpreadsheetTimeZone() {},
  };
  const folder = {
    getId: () => 'folder1',
    createFile(blob) {
      const id = 'file' + Object.keys(files).length;
      files[id] = { blob, parent: 'folder1' };
      return { getId: () => id };
    },
  };
  const ctx = {
    console: { log() {}, warn() {}, error: console.error },
    SpreadsheetApp: { create: () => spreadsheet, openById: () => spreadsheet },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => (k in props ? props[k] : null),
      setProperty: (k, v) => { props[k] = String(v); },
    }) },
    CacheService: { getScriptCache: () => ({
      get: (k) => cache[k] ?? null, put: (k, v) => { cache[k] = v; }, remove: (k) => { delete cache[k]; },
    }) },
    // Open Library / TVmaze: answered from made-up fixtures, so tests and the mock server work offline.
    UrlFetchApp: {
      fetch(url, opts) {
        if (url === 'https://ntfy.sh/v1/account') {
          const ok = (opts.headers || {}).Authorization === 'Bearer tk_test';
          return { getResponseCode: () => (ok ? 200 : 401), getContentText: () => JSON.stringify({ username: 'ourhub', stats: { messages_remaining: 249 } }) };
        }
        if (url.startsWith('https://ntfy.sh')) {
          const code = (ctx._ntfyCodes && ctx._ntfyCodes.length) ? ctx._ntfyCodes.shift() : 200;
          ctx._ntfyAuth = (opts.headers || {}).Authorization;
          if (code === 200) ctx._ntfy = (ctx._ntfy || []).concat(JSON.parse(opts.payload));
          return { getResponseCode: () => code, getContentText: () => (code === 200 ? '{}' : '{"code":42901,"error":"limit reached: too many requests"}') };
        }
        const fx = require('./fixtures/readWatch.js');
        const body = url.includes('openlibrary.org/search') ? fx.openLibrary
          : url.includes('tvmaze.com/search/shows') ? fx.tvmazeSearch
          : url.includes('tvmaze.com/shows/9001') ? fx.tvmazeShow : null;
        ctx._fetched = (ctx._fetched || []).concat(url);
        return { getResponseCode: () => (body ? 200 : 404), getContentText: () => JSON.stringify(body) };
      },
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    DriveApp: {
      createFolder: () => folder,
      getFolderById: () => folder,
      getFileById(id) {
        const f = files[id];
        if (!f) throw new Error('no file');
        let given = false;
        return {
          getParents: () => ({ hasNext: () => !given, next: () => { given = true; return { getId: () => f.parent }; } }),
          getBlob: () => f.blob,
        };
      },
    },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      sleep: () => {},
      formatDate: (d, _tz, pattern) => {
        const iso = d.toISOString();
        if (pattern === 'yyyy-MM-dd') return iso.slice(0, 10);
        if (pattern === 'HH:mm') return iso.slice(11, 16);
        if (pattern === 'yyyy-MM-dd_HHmmss') return iso.slice(0, 19).replace('T', '_').replace(/:/g, '');
        return iso.replace(/\.\d+Z$/, '+00:00');
      },
      computeDigest: (_alg, text) => Array.from(crypto.createHash('sha256').update(text, 'utf8').digest()).map(b => (b > 127 ? b - 256 : b)),
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      base64Decode: (s) => Array.from(Buffer.from(s, 'base64')),
      base64Encode: (bytes) => Buffer.from(bytes).toString('base64'),
      newBlob: (bytes, mime, name) => ({ getBytes: () => bytes, getContentType: () => mime, getName: () => name }),
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (text) => ({ setMimeType() { return this; }, text }),
    },
  };
  vm.createContext(ctx);
  for (const f of ['nbeSmsParser.js', 'core.js', 'Code.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f });
  }
  // Every request in Apps Script starts with fresh globals; mimic the per-request caches.
  ctx.post = (body) => {
    vm.runInContext('spreadsheet__ = null; rowsCache__ = {};', ctx);
    return JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).text);
  };
  ctx._props = props;
  ctx._sheets = sheets;
  return ctx;
}

module.exports = { createContext };
