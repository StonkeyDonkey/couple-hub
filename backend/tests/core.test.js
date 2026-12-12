// Tests for backend/core.js. Run with: npm test
const assert = require('assert');
const core = require('../core.js');

let passed = 0;
function check(name, fn) { fn(); passed++; console.log('ok  ' + name); }

check('every table has the common columns first', () => {
  for (const t of Object.keys(core.TABLES)) {
    assert.deepStrictEqual(core.tableColumns(t).slice(0, 4), ['id', 'createdAt', 'updatedAt', 'deleted']);
  }
});

check('both can write shared tables', () => {
  for (const u of ['faris', 'her']) for (const t of ['Notes', 'Dates', 'Letters', 'Moods']) {
    assert.ok(core.canWrite(u, t, 'write'), u + ' ' + t);
  }
});

check('Faris is read-only on her tools except reactions and comments', () => {
  for (const t of ['Transactions', 'Budgets', 'Books', 'Shows', 'Todos']) {
    assert.ok(core.canRead('faris', t));
    assert.ok(!core.canWrite('faris', t, 'write'), t);
    assert.ok(core.canWrite('faris', t, 'react'));
    assert.ok(core.canWrite('faris', t, 'comment'));
    assert.ok(core.canWrite('her', t, 'write'));
  }
});

check('private tables are closed to the generic API', () => {
  for (const u of ['faris', 'her']) for (const t of ['Config', 'Sessions']) {
    assert.ok(!core.canRead(u, t)); assert.ok(!core.canWrite(u, t, 'write'));
  }
  assert.ok(core.canRead('faris', 'Unparsed') && !core.canRead('her', 'Unparsed'));
  assert.ok(!core.canWrite('faris', 'Unparsed', 'write'));
});

check('unknown users and tables are refused', () => {
  assert.ok(!core.canRead('someone', 'Notes'));
  assert.ok(!core.canRead('faris', 'Nope'));
  assert.ok(!core.canWrite(undefined, 'Notes', 'write'));
});

check('PIN format is 4 to 6 digits', () => {
  for (const p of ['1234', '123456']) assert.ok(core.isValidPinFormat(p));
  for (const p of ['123', '1234567', '12a4', '', null]) assert.ok(!core.isValidPinFormat(p));
});

check('5 wrong PINs lock for 15 minutes, then it unlocks', () => {
  let s = null; const t0 = 1_000_000;
  for (let i = 1; i < core.MAX_PIN_TRIES; i++) {
    s = core.recordWrongPin(s, t0);
    assert.ok(!core.isLocked(s, t0));
  }
  s = core.recordWrongPin(s, t0);
  assert.ok(core.isLocked(s, t0 + 14 * 60 * 1000));
  assert.ok(!core.isLocked(s, t0 + 15 * 60 * 1000));
  // after the lock expires the count starts again
  s = core.recordWrongPin(s, t0 + 16 * 60 * 1000);
  assert.strictEqual(s.tries, 1);
});

check('safeEqual', () => {
  assert.ok(core.safeEqual('1234', '1234'));
  assert.ok(!core.safeEqual('1234', '1235'));
  assert.ok(!core.safeEqual('1234', '12345'));
});

check('rows and config', () => {
  const rows = core.rowsToObjects([['id', 'key', 'value', 'deleted'], ['a', 'herName', 'Test', false], ['b', 'old', 'x', true]]);
  assert.strictEqual(rows.length, 2);
  const cfg = core.configFromRows(rows);
  assert.deepStrictEqual(cfg, { herName: 'Test' });
  assert.deepStrictEqual(core.publicNames(cfg), { herName: 'Test', herNickname: 'Test', farisName: 'Faris' });
});

console.log('\n' + passed + ' checks passed');
