// A local stand-in for the Apps Script web app, for trying the front end without
// touching real data. Uses the real Code.js with fake Google services.
//   node backend/tests/mockServer.js     (PINs: Faris 1111, her 2222)
//   cd frontend && VITE_API_URL=http://localhost:8787 npm run dev
const http = require('http');
const { createContext } = require('./fakeAppsScript');

const gs = createContext();
gs.setup();
gs._props.FARIS_PIN = '1111';
gs._props.HER_PIN = '2222';
gs._props.SMS_TOKEN = 'test-sms-token'; // local testing only
// A start date ~1 year back so the days counter shows something.
const cfg = gs._sheets.Config._rows();
const row = cfg.find((r) => r.includes('startDate'));
row[cfg[0].indexOf('value')] = '2025-12-01';

http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'POST') { res.end('mock ok'); return; }
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(gs.post(JSON.parse(body || '{}'))));
  });
}).listen(8787, () => console.log('Mock API on http://localhost:8787'));
