// Runs the real Code.js router against fake Apps Script services.
const assert = require('assert');
const { createContext } = require('./fakeAppsScript');

let passed = 0;
function check(name, fn) { fn(); passed++; console.log('ok  ' + name); }

const gs = createContext();
gs.setup();
gs._props.FARIS_PIN = '1111';
gs._props.HER_PIN = '2222';
const post = gs.post;
let her, faris;

check('setup makes every tab and the default config', () => {
  assert.ok(gs._sheets.Notes && gs._sheets.Todos && gs._sheets.Config);
  assert.ok(gs._props.SHEET_ID && gs._props.PHOTOS_FOLDER_ID && gs._props.SMS_TOKEN);
  assert.deepStrictEqual(post({ action: 'names' }).data, { herName: 'Menna', herNickname: 'Manmony', farisName: 'Faris' });
});

check('login with the right PIN, refuse the wrong one', () => {
  assert.strictEqual(post({ action: 'login', user: 'her', pin: '9999' }).error, 'wrong_pin');
  her = post({ action: 'login', user: 'her', pin: '2222' }).data.token;
  faris = post({ action: 'login', user: 'faris', pin: '1111' }).data.token;
  assert.ok(her && faris);
  assert.strictEqual(post({ action: 'me', token: her }).data.user, 'her');
  assert.strictEqual(post({ action: 'sync', token: 'nope' }).error, 'unauthorized');
});

let noteId;
check('post a note, partner sees it in sync', () => {
  const res = post({ action: 'upsert', token: her, table: 'Notes', row: { id: 'clientNote1', type: 'note', text: 'hi love', sticker: '💗' } });
  assert.ok(res.ok, JSON.stringify(res));
  noteId = res.data.id;
  assert.strictEqual(noteId, 'clientNote1');
  assert.strictEqual(res.data.author, 'her');
  const sync = post({ action: 'sync', token: faris, since: '' }).data;
  assert.strictEqual(sync.rows.Notes.length, 1);
  assert.strictEqual(sync.rows.Notes[0].sticker, '💗');
  assert.strictEqual(sync.rows.Notes[0].pinned, false);
  assert.deepStrictEqual(sync.rows.Notes[0].reactions, {});
  assert.ok(sync.now);
});

check('react and reply', () => {
  assert.deepStrictEqual(post({ action: 'react', token: faris, table: 'Notes', id: noteId, emoji: '🥰' }).data.reactions, { faris: '🥰' });
  const r = post({ action: 'comment', token: faris, table: 'Notes', id: noteId, text: 'miss you' }).data;
  assert.strictEqual(r.replies.length, 1);
  assert.strictEqual(r.replies[0].user, 'faris');
  // still one row in the sheet (updated in place, not appended)
  assert.strictEqual(gs._sheets.Notes._rows().length, 2);
});

check("Faris can't edit or delete her note", () => {
  const edit = post({ action: 'upsert', token: faris, table: 'Notes', row: { id: noteId, text: 'changed' } }).data;
  assert.strictEqual(edit.text, 'hi love');
  assert.strictEqual(post({ action: 'remove', token: faris, table: 'Notes', id: noteId }).error, 'forbidden');
});

check('one mood per person per day', () => {
  post({ action: 'upsert', token: her, table: 'Moods', row: { id: 'mood000001', date: '2026-12-12', mood: 'happy' } });
  const second = post({ action: 'upsert', token: her, table: 'Moods', row: { id: 'mood000002', date: '2026-12-12', mood: 'tired' } }).data;
  assert.strictEqual(second.id, 'mood000001');
  assert.strictEqual(second.mood, 'tired');
  const moods = post({ action: 'sync', token: faris, since: '' }).data.rows.Moods;
  assert.strictEqual(moods.length, 1);
});

check('photo upload and download, only from the photos folder', () => {
  const b64 = Buffer.from('fake-jpeg').toString('base64');
  const { photoId } = post({ action: 'uploadPhoto', token: her, base64: b64, mime: 'image/jpeg' }).data;
  const got = post({ action: 'photo', token: faris, photoId }).data;
  assert.strictEqual(got.base64, b64);
  assert.strictEqual(got.mime, 'image/jpeg');
  assert.strictEqual(post({ action: 'uploadPhoto', token: her, base64: b64, mime: 'text/html' }).error, 'bad_input');
  assert.strictEqual(post({ action: 'photo', token: her, photoId: 'missing' }).error, 'not_found');
  const mem = post({ action: 'upsert', token: her, table: 'Notes', row: { type: 'memory', photoId, text: 'us', memoryDate: '2026-02-14' } });
  assert.ok(mem.ok);
});

check('delete hides the note in the next sync', () => {
  const before = post({ action: 'sync', token: faris, since: '' }).data;
  assert.ok(post({ action: 'remove', token: her, table: 'Notes', id: noteId }).ok);
  const later = post({ action: 'sync', token: faris, since: before.now }).data;
  const row = later.rows.Notes.find((n) => n.id === noteId);
  assert.ok(row && row.deleted === true);
  const fresh = post({ action: 'sync', token: faris, since: '' }).data;
  assert.ok(!fresh.rows.Notes.some((n) => n.id === noteId));
});

check('to-do: she adds and ticks, Faris only reads', () => {
  const add = post({ action: 'upsert', token: her, table: 'Todos', row: { id: 'todo000001', text: 'Study cardio', list: 'Study', priority: 'high' } });
  assert.ok(add.ok, JSON.stringify(add));
  const done = post({ action: 'upsert', token: her, table: 'Todos', row: { id: 'todo000001', done: true, doneAt: '2026-12-12T10:00:00+02:00' } }).data;
  assert.strictEqual(done.done, true);
  assert.strictEqual(done.text, 'Study cardio');
  assert.strictEqual(post({ action: 'upsert', token: faris, table: 'Todos', row: { text: 'sneaky' } }).error, 'forbidden');
  assert.strictEqual(post({ action: 'remove', token: faris, table: 'Todos', id: 'todo000001' }).error, 'forbidden');
  const todos = post({ action: 'sync', token: faris, since: '' }).data.rows.Todos;
  assert.strictEqual(todos.length, 1);
  assert.strictEqual(todos[0].priority, 'high');
});

check('money: default categories appear, she budgets, Faris reacts', () => {
  const cats = post({ action: 'sync', token: her, since: '' }).data.rows.Categories;
  assert.strictEqual(cats.length, 14);
  // a second sync must not add them again
  assert.strictEqual(post({ action: 'sync', token: her, since: '' }).data.rows.Categories.length, 14);
  const food = cats.find(c => c.name === 'Food & Drinks').id;
  post({ action: 'upsert', token: her, table: 'Budgets', row: { month: '2026-11', categoryId: food, limit: 2000 } });
  const again = post({ action: 'upsert', token: her, table: 'Budgets', row: { month: '2026-11', categoryId: food, limit: 2500 } }).data;
  assert.strictEqual(again.limit, 2500);
  assert.strictEqual(gs._sheets.Budgets._rows().length, 2); // header + one row
  const copied = post({ action: 'copyBudgets', token: her, month: '2026-12' }).data;
  assert.deepStrictEqual(copied.map(b => [b.month, b.limit]), [['2026-12', 2500]]);
  assert.strictEqual(post({ action: 'copyBudgets', token: her, month: '2026-12' }).data.length, 0);
  assert.strictEqual(post({ action: 'copyBudgets', token: faris, month: '2027-01' }).error, 'forbidden');

  assert.ok(post({ action: 'upsert', token: her, table: 'Income', row: { month: '2026-12', amount: 8000, source: 'Salary' } }).ok);
  const tx = post({ action: 'upsert', token: her, table: 'Transactions', row: { amount: 85.5, date: '2026-12-12', categoryId: food, note: 'koshary' } }).data;
  assert.strictEqual(tx.source, 'manual');
  // read back through sync, not just the upsert reply
  const synced = post({ action: 'sync', token: faris, since: '' }).data.rows.Transactions.find(x => x.id === tx.id);
  assert.strictEqual(synced.direction, 'out');
  assert.strictEqual(synced.kind, 'manual');
  assert.deepStrictEqual(post({ action: 'react', token: faris, table: 'Transactions', id: tx.id, emoji: '❤️' }).data.reactions, { faris: '❤️' });
  assert.strictEqual(post({ action: 'comment', token: faris, table: 'Transactions', id: tx.id, text: 'enjoy' }).data.comments.length, 1);
  assert.strictEqual(post({ action: 'upsert', token: faris, table: 'Transactions', row: { id: tx.id, amount: 1 } }).error, 'forbidden');
  assert.strictEqual(post({ action: 'remove', token: her, table: 'Categories', id: food }).error, 'forbidden');
});

check('logout ends the session', () => {
  post({ action: 'logout', token: faris });
  assert.strictEqual(post({ action: 'me', token: faris }).error, 'unauthorized');
  assert.strictEqual(post({ action: 'me', token: her }).data.user, 'her');
});

check('unknown actions and private tables are refused', () => {
  assert.strictEqual(post({ action: 'drop', token: her }).error, 'unknown_action');
  assert.strictEqual(post({ action: 'upsert', token: her, table: 'Sessions', row: {} }).error, 'forbidden');
  assert.strictEqual(post({ action: 'react', token: her, table: 'Config', id: 'x', emoji: '❤️' }).error, 'forbidden');
});

console.log('\n' + passed + ' checks passed');
