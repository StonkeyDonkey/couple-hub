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

check('tables match the spec and every editable field is a real column', () => {
  assert.strictEqual(Object.keys(core.TABLES).length, 20); // SPEC §6
  assert.ok(core.TABLES.Transactions.includes('direction') && core.TABLES.Transactions.includes('dedupeKey'));
  assert.ok(core.TABLES.Categories.includes('system'));
  for (const [table, fields] of Object.entries(core.WRITABLE)) {
    for (const f of fields) assert.ok(core.TABLES[table].includes(f), table + '.' + f);
  }
  for (const t of core.SYNC_TABLES) assert.ok(core.TABLES[t], t);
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

check('rows decode from text and encode back', () => {
  const d = core.decodeRow({ id: 'abc', deleted: 'false', pinned: 'TRUE', amount: '12.5', reactions: '{"her":"❤️"}', replies: '', text: 5 });
  assert.deepStrictEqual(d, { id: 'abc', deleted: false, pinned: true, amount: 12.5, reactions: { her: '❤️' }, replies: [], text: '5' });
  assert.strictEqual(core.encodeValue('pinned', true), 'true');
  assert.strictEqual(core.encodeValue('reactions', { her: '❤️' }), '{"her":"❤️"}');
  assert.strictEqual(core.encodeValue('note', null), '');
  assert.ok(core.isTrue('true') && core.isTrue(true) && !core.isTrue('false') && !core.isTrue(''));
});

check('sync: first sync skips deleted rows, later syncs include them', () => {
  const rows = [
    { id: '1', updatedAt: '2026-12-12T10:00:00+02:00', deleted: false },
    { id: '2', updatedAt: '2026-12-12T11:00:00+02:00', deleted: true },
    { id: '3', updatedAt: '2026-07-12T12:00:00+03:00', deleted: false },
  ];
  assert.deepStrictEqual(core.changedSince(rows, '').map(r => r.id), ['1', '3']);
  // 10:30 Cairo winter time; compares real instants, not text
  assert.deepStrictEqual(core.changedSince(rows, '2026-12-12T10:30:00+02:00').map(r => r.id), ['2']);
});

const note = (o) => Object.assign({ id: 'note00001', type: 'note', text: 'hi', author: 'her', deleted: false }, o);

check('new note: server sets the author, keeps a valid client id', () => {
  const row = core.buildUpsert('faris', 'Notes', null, { id: 'clientId123', type: 'note', text: ' hello ', author: 'her' });
  assert.strictEqual(row.author, 'faris');
  assert.strictEqual(row.id, 'clientId123');
  const bad = core.buildUpsert('faris', 'Notes', null, { id: 'x', type: 'note', text: 'a' });
  assert.strictEqual(bad.id, null);
});

check('notes need text, memories need a photo', () => {
  assert.throws(() => core.buildUpsert('her', 'Notes', null, { type: 'note', text: '  ' }), /bad_input/);
  assert.throws(() => core.buildUpsert('her', 'Notes', null, { type: 'memory', text: 'x' }), /bad_input/);
  assert.throws(() => core.buildUpsert('her', 'Notes', null, { type: 'other', text: 'x' }), /bad_input/);
  assert.ok(core.buildUpsert('her', 'Notes', null, { type: 'memory', photoId: 'p1', memoryDate: '2026-02-14' }));
});

check("partner can pin a note but not edit it", () => {
  const pinned = core.buildUpsert('faris', 'Notes', note(), { pinned: true, text: 'changed' });
  assert.strictEqual(pinned.pinned, true);
  assert.strictEqual(pinned.text, 'hi');
  assert.strictEqual(core.buildUpsert('her', 'Notes', note(), { text: 'edited' }).text, 'edited');
  assert.throws(() => core.buildUpsert('her', 'Notes', note({ deleted: true }), { text: 'x' }), /not_found/);
});

check('only the author can delete a note', () => {
  assert.ok(core.canRemove('her', 'Notes', note()));
  assert.ok(!core.canRemove('faris', 'Notes', note()));
});

check('moods: valid mood and date, user set by server', () => {
  const m = core.buildUpsert('her', 'Moods', null, { date: '2026-12-12', mood: 'loved', user: 'faris' });
  assert.strictEqual(m.user, 'her');
  assert.throws(() => core.buildUpsert('her', 'Moods', null, { date: '2026-12-12', mood: 'angry' }), /bad_input/);
  assert.throws(() => core.buildUpsert('her', 'Moods', null, { date: 'today', mood: 'sad' }), /bad_input/);
  // Faris cannot edit her mood row
  assert.throws(() => core.buildUpsert('faris', 'Moods', m, { mood: 'sad' }), /forbidden/);
});

check('upsert refuses tables that are not open for writing', () => {
  assert.throws(() => core.buildUpsert('faris', 'Todos', null, { text: 'x' }), /forbidden/);
  assert.throws(() => core.buildUpsert('her', 'Sessions', null, {}), /forbidden/);
});

check('reactions: one per person, same emoji toggles off', () => {
  let r = core.toggleReaction({}, 'her', '❤️');
  r = core.toggleReaction(r, 'faris', '😂');
  assert.deepStrictEqual(r, { her: '❤️', faris: '😂' });
  r = core.toggleReaction(r, 'her', '🥰');
  assert.strictEqual(r.her, '🥰');
  r = core.toggleReaction(r, 'her', '🥰');
  assert.ok(!('her' in r));
  assert.throws(() => core.toggleReaction({}, 'her', '💩'), /bad_input/);
});

check('replies: trimmed text, empty refused', () => {
  const list = core.addComment([], 'faris', '  love it ', 'c1', 'now');
  assert.deepStrictEqual(list, [{ id: 'c1', user: 'faris', text: 'love it', at: 'now' }]);
  assert.throws(() => core.addComment(list, 'her', '   ', 'c2', 'now'), /bad_input/);
  assert.strictEqual(core.commentField('Notes'), 'replies');
  assert.strictEqual(core.commentField('Books'), 'comments');
});

check('todos: her tasks, defaults, and checks', () => {
  const td = core.buildUpsert('her', 'Todos', null, { text: ' Buy flowers ', due: '2026-12-20' });
  assert.strictEqual(td.text, 'Buy flowers');
  assert.strictEqual(td.priority, 'normal');
  assert.strictEqual(td.done, false);
  assert.throws(() => core.buildUpsert('her', 'Todos', null, { text: '' }), /bad_input/);
  assert.throws(() => core.buildUpsert('her', 'Todos', null, { text: 'x', priority: 'urgent' }), /bad_input/);
  assert.throws(() => core.buildUpsert('her', 'Todos', null, { text: 'x', due: 'tomorrow' }), /bad_input/);
  const undone = core.buildUpsert('her', 'Todos', Object.assign({}, td, { done: true, doneAt: 'x' }), { done: false });
  assert.strictEqual(undone.doneAt, '');
  assert.throws(() => core.buildUpsert('faris', 'Todos', null, { text: 'x' }), /forbidden/);
  assert.ok(!core.canRemove('faris', 'Todos', td));
  assert.ok(core.canRemove('her', 'Todos', td));
});

check('default categories: 12 envelopes + 2 system ones', () => {
  const rows = core.defaultCategoryRows();
  assert.strictEqual(rows.length, 14);
  assert.deepStrictEqual(rows.filter(r => r.system).map(r => r.name), ['Cash to sort', 'Bank fees']);
  // names the SMS parser suggests must exist
  for (const n of ['Food & Drinks', 'Health', 'Phone & Internet', 'Cash to sort']) assert.ok(rows.some(r => r.name === n), n);
});

check('system categories cannot be renamed, archived or deleted', () => {
  const sys = { id: 'cat0000001', name: 'Bank fees', system: true, archived: false, deleted: false };
  const r = core.buildUpsert('her', 'Categories', sys, { name: 'Fees!', archived: true, emoji: '💸' });
  assert.strictEqual(r.name, 'Bank fees');
  assert.strictEqual(r.archived, false);
  assert.strictEqual(r.emoji, '💸');
  assert.ok(!core.canRemove('her', 'Categories', sys));
  const mine = core.buildUpsert('her', 'Categories', null, { name: 'Pets', emoji: '🐱', color: 'red', system: true });
  assert.strictEqual(mine.system, false);
  assert.strictEqual(mine.color, '#e2e2e2');
});

check('money amounts: positive, 2 decimals', () => {
  const tx = core.buildUpsert('her', 'Transactions', null, { amount: '120.456', date: '2026-12-12', categoryId: 'c1', source: 'sms', kind: 'atm' });
  assert.strictEqual(tx.amount, 120.46);
  assert.strictEqual(tx.source, 'manual');
  assert.strictEqual(tx.kind, 'manual');
  assert.strictEqual(tx.direction, 'out');
  for (const amount of [0, -5, 'abc', 1e9]) {
    assert.throws(() => core.buildUpsert('her', 'Transactions', null, { amount, date: '2026-12-12' }), /bad_input/, String(amount));
  }
  assert.strictEqual(core.buildUpsert('her', 'Budgets', null, { month: '2026-12', categoryId: 'c1', limit: 0 }).limit, 0);
  assert.throws(() => core.buildUpsert('her', 'Income', null, { month: '2026-12-01', amount: 100 }), /bad_input/);
  assert.throws(() => core.buildUpsert('faris', 'Transactions', null, { amount: 5, date: '2026-12-12' }), /forbidden/);
});

check('one limit per category per month', () => {
  const rows = [
    { id: 'b1', month: '2026-12', categoryId: 'c1', deleted: false },
    { id: 'b2', month: '2026-11', categoryId: 'c1', deleted: false },
  ];
  assert.strictEqual(core.findNaturalMatch('Budgets', rows, 'her', { month: '2026-12', categoryId: 'c1' }).id, 'b1');
  assert.strictEqual(core.findNaturalMatch('Budgets', rows, 'her', { month: '2026-12', categoryId: 'c2' }), null);
  assert.strictEqual(core.findNaturalMatch('Notes', rows, 'her', {}), null);
});

check("new month copies the latest earlier month's limits", () => {
  const b = (month, categoryId, limit, deleted = false) => ({ month, categoryId, limit, deleted });
  const budgets = [b('2026-10', 'food', 1000), b('2026-11', 'food', 1500), b('2026-11', 'gifts', 300), b('2026-11', 'old', 50, true), b('2026-12', 'gifts', 400)];
  assert.deepStrictEqual(core.budgetsToCopy(budgets, '2026-12'), [{ month: '2026-12', categoryId: 'food', limit: 1500 }]);
  assert.deepStrictEqual(core.budgetsToCopy(budgets, '2026-10'), []);
  // skipping a month copies from the last one that had limits
  assert.strictEqual(core.budgetsToCopy(budgets, '2027-02').length, 1);
});

console.log('\n' + passed + ' checks passed');
