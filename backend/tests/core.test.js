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
  assert.strictEqual(Object.keys(core.TABLES).length, 21); // SPEC §6
  assert.ok(core.TABLES.Transactions.includes('direction') && core.TABLES.Transactions.includes('dedupeKey'));
  assert.ok(core.TABLES.Categories.includes('system'));
  for (const [table, fields] of Object.entries(core.WRITABLE)) {
    for (const f of fields) assert.ok(core.TABLES[table].includes(f), table + '.' + f);
  }
  for (const t of core.SYNC_TABLES) assert.ok(core.TABLES[t], t);
});

check('both can write shared tables', () => {
  for (const u of ['faris', 'her']) for (const t of ['Notes', 'Dates', 'Letters', 'Moods', 'Arrows']) {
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

check('arrows: a real date, and the shooter is set by the server', () => {
  const a = core.buildUpsert('her', 'Arrows', null, { date: '2026-12-26', count: 3, user: 'faris' });
  assert.deepStrictEqual([a.user, a.count], ['her', 3]);
  assert.throws(() => core.buildUpsert('her', 'Arrows', null, { date: 'today', count: 1 }), /bad_input/);
  for (const count of [undefined, 0, -2, 1.5, 'many', 10000]) assert.throws(() => core.buildUpsert('her', 'Arrows', null, { date: '2026-12-26', count }), /bad_input/);
  assert.throws(() => core.buildUpsert('faris', 'Arrows', a, { date: '2026-12-25' }), /forbidden/);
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

const { parseNbeSms } = require('../nbeSmsParser.js');
const S = require('./smsSamples.js');
const received = new Date('2026-10-17T12:00:00');
const cats = core.defaultCategoryRows().map((c, i) => Object.assign({ id: 'cat' + i, deleted: false }, c));
const catId = (n) => cats.find(c => c.name === n).id;
let seq = 0;
const ctx = (extra) => Object.assign({ categories: cats, rules: [], transactions: [], today: '2026-10-17', nowTime: '12:00', source: 'sms', newId: () => 'id' + (++seq) }, extra);

check('sms plan: known shop gets its category, no review', () => {
  const plan = core.planSmsIngest(parseNbeSms(S.pharmacy, received), ctx());
  assert.strictEqual(plan.tx.categoryId, catId('Health'));
  assert.strictEqual(plan.tx.needsReview, false);
  assert.strictEqual(plan.tx.source, 'sms');
  assert.strictEqual(plan.tx.balanceAfter, 1790.03);
  assert.strictEqual(plan.fee, null);
  assert.strictEqual(plan.income, null);
});

check('sms plan: same SMS twice is a duplicate', () => {
  const p = parseNbeSms(S.pharmacy, received);
  const first = core.planSmsIngest(p, ctx()).tx;
  assert.strictEqual(core.planSmsIngest(p, ctx({ transactions: [first] })).duplicate, first.id);
});

check('sms plan: InstaPay received becomes income, not spending', () => {
  const plan = core.planSmsIngest(parseNbeSms(S.instapayIn, received), ctx());
  assert.strictEqual(plan.tx.direction, 'in');
  assert.strictEqual(plan.tx.categoryId, '');
  assert.deepStrictEqual(plan.income, { month: '2026-10', amount: 2000, source: 'InstaPay', note: 'سارة احمد محمود علي', transactionId: plan.tx.id });
});

check('sms plan: transfer to a person waits in To sort until a rule exists', () => {
  const p = parseNbeSms(S.instapayOut, received);
  const first = core.planSmsIngest(p, ctx()).tx;
  assert.strictEqual(first.needsReview, true);
  assert.strictEqual(first.categoryId, '');
  const rule = core.ruleFor(first, catId('Gifts'), 'her');
  assert.strictEqual(rule.field, 'counterparty');
  const next = core.planSmsIngest(parseNbeSms(S.instapayOut2, received), ctx({ rules: [Object.assign({ deleted: false }, rule)] })).tx;
  assert.strictEqual(next.categoryId, catId('Gifts'));
  assert.strictEqual(next.needsReview, false);
});

check('sms plan: a rule beats the built-in guess', () => {
  const rules = [{ field: 'merchant', pattern: 'fawry*s almhnds phar s', categoryId: catId('Other'), deleted: false }];
  assert.strictEqual(core.planSmsIngest(parseNbeSms(S.pharmacy, received), ctx({ rules })).tx.categoryId, catId('Other'));
});

check('sms plan: other-bank ATM: hidden 5 EGP fee found, relabelled as cash', () => {
  const first = core.planSmsIngest(parseNbeSms(S.atm1, received), ctx()).tx;
  assert.strictEqual(first.maybeCash, true);
  assert.strictEqual(first.needsReview, true);
  const plan = core.planSmsIngest(parseNbeSms(S.atm2, received), ctx({ transactions: [first] }));
  assert.strictEqual(plan.tx.kind, 'atm');
  assert.strictEqual(plan.tx.categoryId, catId('Cash to sort'));
  assert.strictEqual(plan.tx.hiddenFee, 5);
  assert.strictEqual(plan.fee.amount, 5);
  assert.strictEqual(plan.fee.categoryId, catId('Bank fees'));
  assert.strictEqual(plan.fee.parentId, plan.tx.id);
});

check('sms plan: "always treat as cash" rule', () => {
  const rules = [{ field: 'merchant', pattern: 'CAIRO MARRIOTT HOTEL E CA', categoryId: catId('Cash to sort'), deleted: false }];
  const tx = core.planSmsIngest(parseNbeSms(S.atm1, received), ctx({ rules })).tx;
  assert.strictEqual(tx.kind, 'atm');
  assert.strictEqual(tx.maybeCash, false);
  assert.strictEqual(tx.needsReview, true); // still to split
});

check('review answers', () => {
  const tx = { id: 't', kind: 'card_purchase', maybeCash: true, needsReview: true, categoryId: '' };
  assert.deepStrictEqual(core.applyReview(tx, 'cash', null, 'cash1'), { id: 't', kind: 'atm', maybeCash: false, needsReview: false, categoryId: 'cash1' });
  assert.strictEqual(core.applyReview(tx, 'categorize', 'food').categoryId, 'food');
  assert.throws(() => core.applyReview(tx, 'categorize', ''), /bad_input/);
  assert.throws(() => core.applyReview(tx, 'keepCash'), /bad_input/);
  assert.throws(() => core.applyReview(tx, 'nope'), /bad_input/);
  assert.strictEqual(core.ruleFor({ merchant: '', counterparty: '' }, 'x', 'her'), null);
});

check('cash split: parts up to what is left of the withdrawal', () => {
  const parent = { id: 'atm1', kind: 'atm', amount: 1000, dedupeKey: 'k', deleted: false };
  const rows = core.planSplit(parent, [], [{ categoryId: 'food', amount: 300 }, { categoryId: 'transport', amount: 200, note: 'taxi' }], '2026-10-18', '09:00');
  assert.deepStrictEqual(rows.map(r => [r.kind, r.amount, r.parentId, r.source]), [['cash', 300, 'atm1', 'split'], ['cash', 200, 'atm1', 'split']]);
  const done = rows.map((r, i) => Object.assign({ id: 's' + i, deleted: false }, r));
  assert.strictEqual(core.cashRemaining(parent, done), 500);
  assert.throws(() => core.planSplit(parent, done, [{ categoryId: 'food', amount: 501 }], '2026-10-18', '09:00'), /too_much/);
  assert.throws(() => core.planSplit({ id: 'x', kind: 'card_purchase', amount: 5 }, [], [{ categoryId: 'a', amount: 1 }], 'd', 't'), /bad_input/);
});

check('balance check records the gap as Untracked', () => {
  const last = { balanceAfter: 1790.03 };
  const p = core.planBalanceCheck(1700, last, '2026-10-20', '20:00');
  assert.deepStrictEqual(p.check, { date: '2026-10-20', actualBalance: 1700, lastKnownBalance: 1790.03, difference: -90.03 });
  assert.strictEqual(p.untracked.direction, 'out');
  assert.strictEqual(p.untracked.amount, 90.03);
  assert.strictEqual(p.untracked.balanceAfter, 1700);
  assert.strictEqual(core.planBalanceCheck(1790.03, last, 'd', 't').untracked, null);
  assert.strictEqual(core.planBalanceCheck(500, null, 'd', 't').untracked.balanceAfter, 500);
  assert.throws(() => core.planBalanceCheck('x', last, 'd', 't'), /bad_input/);
});

check('last known balance is the latest row by date and time', () => {
  const rows = [
    { date: '2026-10-15', time: '21:06', balanceAfter: 1790.03, createdAt: '2', deleted: false },
    { date: '2026-10-16', time: '09:00', balanceAfter: null, createdAt: '3', deleted: false },
    { date: '2026-10-14', time: '10:00', balanceAfter: 2000, createdAt: '4', deleted: false },
  ];
  assert.strictEqual(core.lastBalanceRow(rows).balanceAfter, 1790.03);
  assert.strictEqual(core.lastBalanceRow(rows, '2026-10-14 23:59').balanceAfter, 2000);
  assert.strictEqual(core.lastBalanceRow(rows, '2026-10-01 00:00'), null);
});

check('receivedAt from the Shortcut: used only when it parses and is recent', () => {
  const now = Date.parse('2026-10-17T12:00:00Z');
  assert.strictEqual(core.parseReceivedAt('2026-10-17T11:59:00Z', now).toISOString(), '2026-10-17T11:59:00.000Z');
  assert.strictEqual(core.parseReceivedAt('١٧ أكتوبر ٢٠٢٦ في ١١:٥٩', now).getTime(), now);
  assert.strictEqual(core.parseReceivedAt('2020-01-01', now).getTime(), now);
});

check('bank rows: only category and note can change; a category clears To sort', () => {
  const bank = { id: 't1', source: 'sms', kind: 'instapay_out', amount: 100, date: '2026-10-15', categoryId: '', note: '', needsReview: true, maybeCash: false, deleted: false };
  const row = core.buildUpsert('her', 'Transactions', bank, { amount: 1, date: '2020-01-01', categoryId: catId('Gifts'), note: 'mum' });
  assert.strictEqual(row.amount, 100);
  assert.strictEqual(row.date, '2026-10-15');
  assert.strictEqual(row.note, 'mum');
  assert.strictEqual(row.needsReview, false);
  const atm = Object.assign({}, bank, { kind: 'atm' });
  assert.strictEqual(core.buildUpsert('her', 'Transactions', atm, { note: 'x', categoryId: 'c' }).needsReview, true);
  assert.strictEqual(core.buildUpsert('her', 'Transactions', null, { amount: 50, date: '2026-10-15', categoryId: 'c', kind: 'cash' }).kind, 'cash');
  assert.strictEqual(core.buildUpsert('her', 'Transactions', null, { amount: 50, date: '2026-10-15', categoryId: 'c', kind: 'atm' }).kind, 'manual');
});

const RW = require('./fixtures/readWatch.js');
check('Open Library results', () => {
  const books = core.parseOpenLibrary(RW.openLibrary);
  assert.strictEqual(books.length, 2);
  assert.deepStrictEqual(books[0], { key: '/works/OL1W', title: 'The Little Garden', author: 'Nadia Samir',
    coverUrl: 'https://covers.openlibrary.org/b/id/1234567-M.jpg', totalPages: 240, year: 2019 });
  assert.strictEqual(books[1].author, 'Nadia Samir, Omar Fathy');
  assert.strictEqual(books[1].coverUrl, '');
  assert.deepStrictEqual(core.parseOpenLibrary(null), []);
});

check('TVmaze results (http posters become https)', () => {
  const shows = core.parseTvmazeSearch(RW.tvmazeSearch);
  assert.deepStrictEqual(shows[0], { tvmazeId: 9001, title: 'Harbour Lights', year: 2021, network: 'Sample TV',
    posterUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/1/1.jpg' });
  assert.strictEqual(shows[1].posterUrl, '');
  assert.strictEqual(shows[1].network, 'Streamy');
});

check('Wikipedia films: best match first, clean title and poster, no list pages', () => {
  assert.deepStrictEqual(core.parseWikipediaFilms(RW.wikipediaFilms), [
    { title: 'Paper Moons', posterUrl: 'https://upload.wikimedia.org/wikipedia/en/1/11/Paper_Moons_%28film%29.jpg', about: '2019 film by Nadia Samir' },
    { title: 'Paper Moons Rising', posterUrl: '', about: '2023 film' }
  ]);
  assert.deepStrictEqual(core.parseWikipediaFilms({ batchcomplete: '' }), []); // what it sends when nothing matches
});

check('movies: to watch or watched only; series keep their own statuses', () => {
  const m = core.buildUpsert('her', 'Shows', null, { kind: 'movie', title: 'Paper Moons', status: 'want' });
  assert.strictEqual(m.kind, 'movie');
  const seen = core.buildUpsert('her', 'Shows', m, { status: 'finished', rating: 5 });
  assert.strictEqual(seen.kind, 'movie');
  assert.throws(() => core.buildUpsert('her', 'Shows', m, { status: 'paused' }), /bad_input/);
  assert.throws(() => core.buildUpsert('her', 'Shows', null, { title: 'A series', status: 'want' }), /bad_input/);
  assert.strictEqual(core.buildUpsert('her', 'Shows', null, { title: 'A series', status: 'paused' }).kind, '');
});

check('show import: episodes once, specials skipped, re-import adds only new ones', () => {
  let n = 0; const id = () => 'x' + (++n);
  const first = core.planShowImport(RW.tvmazeShow, null, [], id);
  assert.strictEqual(first.show.tvmazeId, 9001);
  assert.strictEqual(first.show.status, 'watching');
  assert.deepStrictEqual(first.episodes.map(e => e.season + 'x' + e.number), ['1x1', '1x2', '1x3', '2x1', '2x2']);
  assert.strictEqual(first.episodes[4].airdate, '');
  const saved = Object.assign({}, first.show, { deleted: false });
  const again = core.planShowImport(RW.tvmazeShow, saved, first.episodes.slice(0, 3).map(e => Object.assign({ deleted: false }, e)), id);
  assert.strictEqual(again.show, null);
  assert.deepStrictEqual(again.episodes.map(e => e.season + 'x' + e.number), ['2x1', '2x2']);
  assert.throws(() => core.planShowImport({}, null, [], id), /lookup_failed/);
});

check('books, sessions, notes: checks', () => {
  const book = core.buildUpsert('her', 'Books', null, { title: '  A Book ', totalPages: 100, currentPage: 150, shelf: 'reading', coverUrl: 'https://x.org/c.jpg' });
  assert.strictEqual(book.title, 'A Book');
  assert.strictEqual(book.currentPage, 100);
  assert.throws(() => core.buildUpsert('her', 'Books', null, { title: 'x', shelf: 'nope' }), /bad_input/);
  assert.throws(() => core.buildUpsert('her', 'Books', null, { title: 'x', shelf: 'want', coverUrl: 'javascript:alert(1)' }), /bad_input/);
  assert.throws(() => core.buildUpsert('her', 'Books', null, { title: 'x', shelf: 'finished', rating: 9 }), /bad_input/);
  assert.throws(() => core.buildUpsert('faris', 'Books', null, { title: 'x', shelf: 'want' }), /forbidden/);
  assert.strictEqual(core.buildUpsert('her', 'ReadingSessions', null, { bookId: 'b', date: '2026-12-12', minutes: 25, fromPage: 10, toPage: 30 }).minutes, 25);
  assert.throws(() => core.buildUpsert('her', 'ReadingSessions', null, { bookId: 'b', date: '2026-12-12', fromPage: 30, toPage: 10 }), /bad_input/);
  assert.throws(() => core.buildUpsert('her', 'ReadingSessions', null, { bookId: 'b', date: '2026-12-12' }), /bad_input/);
  assert.throws(() => core.buildUpsert('her', 'BookNotes', null, { bookId: 'b', kind: 'quote', text: ' ' }), /bad_input/);
});

check('shows, episodes, reflections: checks', () => {
  assert.throws(() => core.buildUpsert('her', 'Episodes', null, { watchedAt: '' }), /bad_input/);
  const ep = { id: 'e', showId: 's', season: 1, number: 1, title: 'Pilot', watchedAt: '', deleted: false };
  const ticked = core.buildUpsert('her', 'Episodes', ep, { watchedAt: '2026-12-12T20:00:00Z', title: 'changed', season: 9 });
  assert.strictEqual(ticked.title, 'Pilot');
  assert.strictEqual(ticked.season, 1);
  assert.strictEqual(core.canRemove('her', 'Episodes', ep), false);
  assert.throws(() => core.buildUpsert('her', 'Shows', null, { title: 'x', status: 'binging' }), /bad_input/);
  const r = core.buildUpsert('her', 'Reflections', null, { showId: 's', scope: 'season', season: 1, number: 4, text: 'Loved it', rating: 5 });
  assert.strictEqual(r.number, null);
  assert.throws(() => core.buildUpsert('her', 'Reflections', null, { showId: 's', scope: 'episode', season: 1, text: 'x' }), /bad_input/);
  assert.throws(() => core.buildUpsert('her', 'Reflections', null, { showId: 's', scope: 'show' }), /bad_input/);
});

check('dates that Sheets turned into date-times are read back as days', () => {
  const row = core.decodeRow({ id: 'b', title: 'X', shelf: 'reading', startedAt: '2026-12-12T00:00:00+02:00', finishedAt: '',
    totalPages: '100', currentPage: '5', month: '2026-12-01T00:00:00+02:00', watchedAt: '2026-12-12T20:00:00Z' });
  assert.strictEqual(row.startedAt, '2026-12-12');
  assert.strictEqual(row.finishedAt, '');
  assert.strictEqual(row.month, '2026-12');
  assert.strictEqual(row.watchedAt, '2026-12-12T20:00:00Z'); // a real time stays
  // and such a book can now be edited (it was refused before)
  assert.strictEqual(core.buildUpsert('her', 'Books', Object.assign({ deleted: false }, row), { currentPage: 30 }).currentPage, 30);
});

check('letters: hidden text, unlock dates', () => {
  const l = { id: 'l1', author: 'faris', title: 't', unlockType: 'date', unlockDate: '2026-12-20', body: 'secret', openedAt: '', deleted: false };
  assert.strictEqual(core.letterForUser(l, 'her').body, '');
  assert.strictEqual(core.letterForUser(l, 'faris').body, 'secret');
  assert.throws(() => core.planOpenLetter(l, 'her', '2026-12-19', 'now'), /locked/);
  assert.strictEqual(core.planOpenLetter(l, 'her', '2026-12-20', 'now').openedAt, 'now');
  assert.throws(() => core.planOpenLetter(l, 'faris', '2026-12-20', 'now'), /forbidden/);
  assert.throws(() => core.planOpenLetter({ ...l, unlockDate: '' }, 'her', '2026-12-20', 'now'), /locked/);
  assert.throws(() => core.buildUpsert('her', 'Letters', null, { title: 't', unlockType: 'date', unlockDate: 'x', body: 'b' }), /bad_input/);
  const any = core.buildUpsert('her', 'Letters', null, { title: 't', unlockType: 'anytime', unlockDate: '2026-01-01', body: 'b', openedAt: 'hack' });
  assert.strictEqual(any.unlockDate, '');
  assert.strictEqual(any.openedAt, '');
  assert.strictEqual(any.author, 'her');
});

check('start date: ISO or day-first, anything else is ignored', () => {
  assert.strictEqual(core.startDayOf('2023-03-29'), '2023-03-29');
  assert.strictEqual(core.startDayOf('2023-03-29T00:00:00+02:00'), '2023-03-29');
  assert.strictEqual(core.startDayOf('29/03/2023'), '2023-03-29');
  assert.strictEqual(core.startDayOf('5/1/2023'), '2023-01-05');
  assert.strictEqual(core.startDayOf('03/29/2023'), '');
  assert.strictEqual(core.startDayOf(''), '');
});

check('love messages: menu kinds and a typed message', () => {
  const names = { farisName: 'Fayrori', herName: 'Menna', herNickname: 'Manmony' };
  assert.deepStrictEqual(core.buildNotification('hug', 'faris', names), { title: 'Fayrori is sending you hugs', message: '🤗🤗🤗' });
  assert.strictEqual(core.buildNotification('heart', 'her', names).title, 'Manmony is thinking of you');
  assert.deepStrictEqual(core.buildNotification('custom', 'her', names, '  come  home\nsoon '), { title: 'Manmony 💌', message: 'come home soon' });
  assert.throws(() => core.buildNotification('custom', 'her', names, '   '));
  assert.throws(() => core.buildNotification('nope', 'her', names));
  assert.strictEqual(Array.from(core.cleanLoveText('💗'.repeat(200))).length, 120);
});

check('reading reminder: Thursday to Saturday, only if she has not read that day', () => {
  // 2026-12-20 is a Sunday
  const days = ['20', '21', '22', '23', '24', '25', '26'].map((d) => core.readingReminderDay('2026-12-' + d, []));
  assert.deepStrictEqual(days, [null, null, null, null, 4, 5, 6]);
  const read = { date: '2026-12-24', deleted: false };
  assert.strictEqual(core.readingReminderDay('2026-12-24', [read]), null);
  assert.strictEqual(core.readingReminderDay('2026-12-25', [read]), 5);
  assert.strictEqual(core.readingReminderDay('2026-12-24', [{ ...read, deleted: true }]), 4);
  const names = { farisName: 'Fayrori', herName: 'Menna', herNickname: 'Manmony' };
  for (const d of [4, 5, 6]) assert.match(core.buildNotification('reading', 'her', names, d).title, /^Manmony, /);
});

console.log('\n' + passed + ' checks passed');
