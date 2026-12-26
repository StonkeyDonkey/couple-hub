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

check('a Sheet from before the daily arrow gets its Arrows tab by itself; other missing tabs still fail', () => {
  delete gs._sheets.Arrows;
  const sync = post({ action: 'sync', token: her, since: '', arrows: true });
  assert.ok(sync.ok, JSON.stringify(sync));
  assert.deepStrictEqual(sync.data.rows.Arrows, []);
  // the app from before the arrows can't take a table it doesn't know
  assert.ok(!('Arrows' in post({ action: 'sync', token: her, since: '' }).data.rows));
  assert.ok(gs._sheets.Arrows._rows()[0].includes('date'));
  const moods = gs._sheets.Moods;
  delete gs._sheets.Moods;
  assert.strictEqual(post({ action: 'sync', token: her, since: '' }).error, 'missing_tab_Moods');
  gs._sheets.Moods = moods;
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

const S = require('./smsSamples.js');
check('bank SMS: token, saving, duplicates, unparsed', () => {
  assert.strictEqual(post({ action: 'sms', token: 'wrong', text: S.pharmacy }).error, 'unauthorized');
  assert.strictEqual(post({ action: 'sms', token: her, text: S.pharmacy }).error, 'unauthorized'); // her login token is not the SMS token
  const ok = post({ action: 'sms', token: gs._props.SMS_TOKEN, text: S.pharmacy, receivedAt: 'whatever' }).data;
  assert.strictEqual(ok.status, 'saved');
  assert.strictEqual(post({ action: 'sms', token: gs._props.SMS_TOKEN, text: S.pharmacy }).data.status, 'duplicate');
  assert.strictEqual(post({ action: 'pasteSms', token: her, text: S.pharmacy }).data.status, 'duplicate');
  assert.strictEqual(post({ action: 'pasteSms', token: faris, text: S.zara }).error, 'forbidden');
  assert.strictEqual(post({ action: 'pasteSms', token: her, text: S.otp }).data.status, 'unparsed');
  const fSync = post({ action: 'sync', token: faris, since: '' }).data.rows;
  assert.strictEqual(fSync.Unparsed.length, 1);
  assert.ok(!('Unparsed' in post({ action: 'sync', token: her, since: '' }).data.rows));
  const health = fSync.Categories.find(c => c.name === 'Health').id;
  const tx = fSync.Transactions.find(t => t.id === ok.id);
  assert.strictEqual(tx.categoryId, health);
  assert.strictEqual(tx.kind, 'card_purchase');
});

check('bank SMS: InstaPay in adds income; deleting it removes the income', () => {
  const r = post({ action: 'sms', token: gs._props.SMS_TOKEN, text: S.instapayIn }).data;
  let income = post({ action: 'sync', token: her, since: '' }).data.rows.Income.filter(i => i.transactionId === r.id);
  assert.strictEqual(income.length, 1);
  assert.strictEqual(income[0].amount, 2000);
  post({ action: 'remove', token: her, table: 'Transactions', id: r.id });
  income = post({ action: 'sync', token: her, since: '' }).data.rows.Income.filter(i => i.transactionId === r.id);
  assert.strictEqual(income.length, 0);
});

check('To sort: categorize with a rule sorts the next one automatically', () => {
  const first = post({ action: 'sms', token: gs._props.SMS_TOKEN, text: S.instapayOut }).data;
  assert.strictEqual(first.needsReview, true);
  const cats = post({ action: 'sync', token: her, since: '' }).data.rows.Categories;
  const gifts = cats.find(c => c.name === 'Gifts').id;
  assert.strictEqual(post({ action: 'review', token: faris, id: first.id, as: 'categorize', categoryId: gifts }).error, 'forbidden');
  const res = post({ action: 'review', token: her, id: first.id, as: 'categorize', categoryId: gifts, makeRule: true }).data;
  assert.strictEqual(res[0].needsReview, false);
  const rules = post({ action: 'sync', token: her, since: '' }).data.rows.Rules;
  assert.strictEqual(rules.length, 1);
  const second = post({ action: 'sms', token: gs._props.SMS_TOKEN, text: S.instapayOut2 }).data;
  assert.strictEqual(second.needsReview, false);
});

check('ATM: fee row, cash answer, split, wallet', () => {
  const a1 = post({ action: 'sms', token: gs._props.SMS_TOKEN, text: S.atm1 }).data;
  const a2 = post({ action: 'sms', token: gs._props.SMS_TOKEN, text: S.atm2 }).data;
  assert.strictEqual(a2.kind, 'atm');
  assert.strictEqual(a2.fee, 5);
  // first one was only "maybe cash": she says it was cash
  const cats = post({ action: 'sync', token: her, since: '' }).data.rows.Categories;
  const id = (n) => cats.find(c => c.name === n).id;
  const ans = post({ action: 'review', token: her, id: a1.id, as: 'cash' }).data[0];
  assert.strictEqual(ans.kind, 'atm');
  assert.strictEqual(ans.categoryId, id('Cash to sort'));
  const split = post({ action: 'splitCash', token: her, transactionId: a2.id, parts: [{ categoryId: id('Food & Drinks'), amount: 300 }, { categoryId: id('Transport'), amount: 200 }] }).data;
  assert.strictEqual(split.length, 3); // 2 parts + parent marked sorted
  assert.strictEqual(post({ action: 'splitCash', token: her, transactionId: a2.id, parts: [{ categoryId: id('Food & Drinks'), amount: 600 }] }).error, 'too_much');
  const txs = post({ action: 'sync', token: her, since: '' }).data.rows.Transactions;
  const fee = txs.find(t => t.parentId === a2.id && t.kind === 'fee');
  assert.strictEqual(fee.amount, 5);
  assert.strictEqual(fee.categoryId, id('Bank fees'));
});

check('balance check adds an Untracked row and becomes the last balance', () => {
  assert.strictEqual(post({ action: 'balanceCheck', token: faris, actualBalance: 100 }).error, 'forbidden');
  // Newest balance by date is the pharmacy SMS (15 Oct, 1790.03), not the September ATM ones.
  const r = post({ action: 'balanceCheck', token: her, actualBalance: 1700 }).data;
  assert.strictEqual(r.check.lastKnownBalance, 1790.03);
  assert.strictEqual(r.check.difference, -90.03);
  assert.strictEqual(r.transaction.kind, 'untracked');
  assert.strictEqual(r.transaction.amount, 90.03);
});

check('Read: search, add a book, log a session, Faris reacts but cannot edit', () => {
  assert.strictEqual(post({ action: 'searchBooks', token: her, q: 'x' }).error, 'bad_input');
  const found = post({ action: 'searchBooks', token: her, q: 'little garden' }).data;
  assert.strictEqual(found[0].title, 'The Little Garden');
  assert.ok(gs._fetched.some(u => u.includes('q=little%20garden')));
  const book = post({ action: 'upsert', token: her, table: 'Books', row: { title: found[0].title, author: found[0].author, coverUrl: found[0].coverUrl, totalPages: 240, shelf: 'reading', startedAt: '2026-12-01' } }).data;
  const s = post({ action: 'upsert', token: her, table: 'ReadingSessions', row: { bookId: book.id, date: '2026-12-12', minutes: 30, fromPage: 0, toPage: 40 } }).data;
  assert.strictEqual(s.toPage, 40);
  assert.strictEqual(post({ action: 'upsert', token: faris, table: 'Books', row: { id: book.id, title: 'mine', shelf: 'want' } }).error, 'forbidden');
  assert.strictEqual(post({ action: 'react', token: faris, table: 'Books', id: book.id, emoji: '❤️' }).data.reactions.faris, '❤️');
  const rows = post({ action: 'sync', token: faris, since: '' }).data.rows;
  assert.strictEqual(rows.Books.length, 1);
  assert.strictEqual(rows.ReadingSessions.length, 1);
});

check('Watch: search, import a show with episodes, tick, reflect', () => {
  assert.strictEqual(post({ action: 'searchShows', token: her, q: 'harbour' }).data[0].tvmazeId, 9001);
  assert.strictEqual(post({ action: 'importShow', token: faris, tvmazeId: 9001 }).error, 'forbidden');
  const imp = post({ action: 'importShow', token: her, tvmazeId: 9001 }).data;
  assert.strictEqual(imp.added, 5);
  assert.strictEqual(post({ action: 'importShow', token: her, tvmazeId: 9001 }).data.added, 0); // nothing new
  assert.strictEqual(post({ action: 'importShow', token: her, tvmazeId: 4040 }).error, 'lookup_failed');
  let rows = post({ action: 'sync', token: her, since: '' }).data.rows;
  assert.strictEqual(rows.Shows.length, 1);
  assert.strictEqual(rows.Episodes.length, 5);
  const pilot = rows.Episodes.find(e => e.season === 1 && e.number === 1);
  assert.strictEqual(pilot.title, 'Pilot');
  assert.strictEqual(pilot.showId, imp.showId);
  const t = post({ action: 'upsert', token: her, table: 'Episodes', row: { id: pilot.id, watchedAt: '2026-12-12T20:00:00Z' } }).data;
  assert.strictEqual(t.watchedAt, '2026-12-12T20:00:00Z');
  assert.strictEqual(post({ action: 'remove', token: her, table: 'Episodes', id: pilot.id }).error, 'forbidden');
  const refl = post({ action: 'upsert', token: her, table: 'Reflections', row: { showId: imp.showId, scope: 'episode', season: 1, number: 1, text: 'What an opening', rating: 4, emoji: '🥹' } }).data;
  assert.strictEqual(post({ action: 'comment', token: faris, table: 'Reflections', id: refl.id, text: 'Told you!' }).data.comments.length, 1);
});

check('Watch: search a movie, save it, rate it, reflect', () => {
  const shows = gs._sheets.Shows._rows();
  shows.forEach(r => r.splice(shows[0].indexOf('kind'), 1)); // the live Sheet was made before movies
  const hit = post({ action: 'searchMovies', token: her, q: 'paper moons' }).data[0];
  assert.ok(gs._fetched.at(-1).endsWith('%20paper%20moons'));
  const row = { id: 'movie12345', kind: 'movie', title: hit.title, posterUrl: hit.posterUrl, status: 'want' };
  assert.strictEqual(post({ action: 'upsert', token: faris, table: 'Shows', row }).error, 'forbidden');
  assert.ok(post({ action: 'upsert', token: her, table: 'Shows', row }).ok);
  assert.ok(post({ action: 'upsert', token: her, table: 'Shows', row: { id: 'movie12345', status: 'finished', rating: 4 } }).ok);
  const refl = post({ action: 'upsert', token: her, table: 'Reflections', row: { showId: 'movie12345', scope: 'show', text: 'Cried twice', rating: 4 } }).data;
  assert.strictEqual(post({ action: 'comment', token: faris, table: 'Reflections', id: refl.id, text: 'Only twice?' }).data.comments.length, 1);
  const saved = post({ action: 'sync', token: faris, since: '' }).data.rows.Shows;
  const movie = saved.find(s => s.id === 'movie12345');
  assert.deepStrictEqual([movie.kind, movie.status, movie.rating, movie.title], ['movie', 'finished', 4, 'Paper Moons']);
  assert.ok(saved.some(s => s.tvmazeId === 9001 && !s.kind)); // the series from before is untouched
});

check('countdowns: both add, a bad date is refused', () => {
  const d = post({ action: 'upsert', token: faris, table: 'Dates', row: { id: 'dateTrip01', title: 'Trip to Dahab', date: '2027-03-01', emoji: '🏖️', repeatsYearly: false, kind: 'weird' } });
  assert.ok(d.ok, JSON.stringify(d));
  assert.strictEqual(d.data.kind, 'countdown');
  assert.strictEqual(post({ action: 'upsert', token: her, table: 'Dates', row: { title: 'x', date: 'soon' } }).error, 'bad_input');
  assert.ok(post({ action: 'upsert', token: her, table: 'Dates', row: { id: 'dateTrip01', title: 'Trip to Dahab!', date: '2027-03-01' } }).ok);
});

check('letters: a sealed letter never reaches her before it unlocks', () => {
  const secret = 'the secret words';
  const future = post({ action: 'upsert', token: faris, table: 'Letters', row: { id: 'letterFut1', title: 'Open when you pass', unlockType: 'date', unlockDate: '2099-01-01', body: secret } });
  assert.ok(future.ok, JSON.stringify(future));
  assert.strictEqual(future.data.body, secret); // the writer sees his own letter
  post({ action: 'upsert', token: faris, table: 'Letters', row: { id: 'letterAny1', title: 'Open when stressed', unlockType: 'anytime', body: 'breathe ' + secret } });
  post({ action: 'upsert', token: faris, table: 'Letters', row: { id: 'letterOld1', title: 'Open on our day', unlockType: 'date', unlockDate: '2020-01-01', body: 'happy day' } });
  const raw = JSON.stringify(post({ action: 'sync', token: her, since: '' }).data);
  assert.ok(!raw.includes('secret') && !raw.includes('happy day'), 'no letter text before opening');
  const herSync = post({ action: 'sync', token: her, since: '' }).data.rows.Letters;
  assert.strictEqual(herSync.length, 3);
  // Too early: refused, and still no text.
  const early = post({ action: 'openLetter', token: her, id: 'letterFut1' });
  assert.strictEqual(early.error, 'locked');
  assert.ok(!JSON.stringify(early).includes(secret));
  // She can't edit or delete his letter, and he can't open his own.
  assert.strictEqual(post({ action: 'upsert', token: her, table: 'Letters', row: { id: 'letterFut1', unlockDate: '2020-01-01' } }).error, 'forbidden');
  assert.strictEqual(post({ action: 'remove', token: her, table: 'Letters', id: 'letterFut1' }).error, 'forbidden');
  assert.strictEqual(post({ action: 'openLetter', token: faris, id: 'letterAny1' }).error, 'forbidden');
  // Anytime and past-date letters open, and he sees when.
  const opened = post({ action: 'openLetter', token: her, id: 'letterAny1' });
  assert.ok(opened.ok && opened.data.body === 'breathe ' + secret && opened.data.openedAt);
  assert.strictEqual(post({ action: 'openLetter', token: her, id: 'letterOld1' }).data.body, 'happy day');
  const hisView = post({ action: 'sync', token: faris, since: '' }).data.rows.Letters;
  assert.ok(hisView.find((l) => l.id === 'letterAny1').openedAt);
  assert.ok(!hisView.find((l) => l.id === 'letterFut1').openedAt);
  // Opened letters keep their text for her; the future one still has none.
  const after = post({ action: 'sync', token: her, since: '' }).data.rows.Letters;
  assert.strictEqual(after.find((l) => l.id === 'letterAny1').body, 'breathe ' + secret);
  assert.strictEqual(after.find((l) => l.id === 'letterFut1').body, '');
  // An opened letter can't be rewritten.
  assert.strictEqual(post({ action: 'upsert', token: faris, table: 'Letters', row: { id: 'letterAny1', body: 'changed' } }).error, 'forbidden');
  // She writes one for him too.
  assert.ok(post({ action: 'upsert', token: her, table: 'Letters', row: { title: 'Open when you miss me', unlockType: 'anytime', body: 'hi' } }).ok);
});

// A made-up phone: subscribes with real keys and can decrypt what it is sent, like an iPhone.
function fakePhone(name) {
  const c = require('crypto');
  const dh = c.createECDH('prime256v1'); dh.generateKeys();
  const auth = c.randomBytes(16);
  const endpoint = 'https://web.push.apple.com/' + name;
  const hkdf = (ikm, salt, info, n) => Buffer.from(c.hkdfSync('sha256', ikm, salt, info, n));
  return {
    endpoint,
    sub: { endpoint, keys: { p256dh: dh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } },
    got: () => (gs._pushes || []).filter((p) => p.url === endpoint && p.code === 201).map(({ body }) => {
      const salt = body.subarray(0, 16), their = body.subarray(21, 86), sealed = body.subarray(86);
      const ikm = hkdf(dh.computeSecret(their), auth, Buffer.concat([Buffer.from('WebPush: info\0'), dh.getPublicKey(), their]), 32);
      const d = c.createDecipheriv('aes-128-gcm', hkdf(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), hkdf(ikm, salt, 'Content-Encoding: nonce\0', 12));
      d.setAuthTag(sealed.subarray(-16));
      const text = Buffer.concat([d.update(sealed.subarray(0, -16)), d.final()]);
      return JSON.parse(text.subarray(0, -1)).notification; // the last byte is padding
    }),
  };
}

check('notifications: subscribe, send, never the words; one heart per 10 s', () => {
  const again = (u) => gs.CacheService.getScriptCache().remove('heart_' + u);
  const herPhone = fakePhone('her1'), hisPhone = fakePhone('his1');
  // nobody turned them on yet: says so, and a note still saves
  assert.deepStrictEqual(post({ action: 'notify', token: faris }).data, { sent: false, code: 0, noDevice: true });
  const set = post({ action: 'notifySettings', token: her }).data;
  assert.ok(set.key.length === 87 && set.partnerOn === false);
  assert.strictEqual(post({ action: 'notifySettings', token: faris }).data.key, set.key); // made once
  assert.ok(!JSON.stringify(set).includes(JSON.parse(gs._props.PUSH_KEYS).priv));
  // turning them on
  assert.strictEqual(post({ action: 'pushSubscribe', sub: herPhone.sub }).error, 'unauthorized');
  assert.strictEqual(post({ action: 'pushSubscribe', token: her, sub: { ...herPhone.sub, endpoint: 'https://evil.example/web.push.apple.com/x' } }).error, 'bad_input');
  assert.strictEqual(post({ action: 'pushSubscribe', token: her, sub: { endpoint: herPhone.endpoint, keys: { p256dh: 'nope', auth: 'x' } } }).error, 'bad_input');
  for (let i = 0; i < 2; i++) assert.ok(post({ action: 'pushSubscribe', token: her, sub: herPhone.sub, device: 'iPhone' }).ok);
  assert.ok(post({ action: 'pushSubscribe', token: faris, sub: hisPhone.sub, device: 'iPhone' }).ok);
  assert.strictEqual(JSON.parse(gs._props.PUSH_SUBS).length, 2); // saying it twice is fine
  assert.strictEqual(post({ action: 'notifySettings', token: faris }).data.partnerOn, true);
  // the heart
  assert.deepStrictEqual(post({ action: 'notify', token: faris }).data, { sent: true, code: 201, noDevice: false });
  assert.deepStrictEqual(herPhone.got(), [{ title: 'Faris is thinking of you', body: 'Sending you love 💗', navigate: 'https://stonkeydonkey.github.io/couple-hub/' }]);
  assert.deepStrictEqual(post({ action: 'notify', token: faris }).data, { tooSoon: true });
  again('faris');
  post({ action: 'notify', token: faris, kind: 'kiss' });
  again('faris');
  post({ action: 'notify', token: faris, kind: 'custom', text: 'dinner at 8?' });
  assert.deepStrictEqual(herPhone.got().slice(1).map((n) => n.title + '|' + n.body), ['Faris is sending you kisses|😘😘😘', 'Faris 💌|dinner at 8?']);
  assert.strictEqual(post({ action: 'notify', token: her, kind: 'custom', text: '  ' }).error, 'bad_input');
  assert.strictEqual(post({ action: 'notify', token: her, kind: 'shout' }).error, 'bad_input');
  // notes and letters
  post({ action: 'upsert', token: her, table: 'Notes', row: { id: 'noteNotify1', type: 'note', text: 'private words' } });
  post({ action: 'upsert', token: her, table: 'Notes', row: { id: 'noteNotify1', type: 'note', text: 'edited words' } }); // an edit: no second one
  post({ action: 'upsert', token: faris, table: 'Letters', row: { id: 'letterPush1', title: 'Open when bored', unlockType: 'anytime', body: 'secret letter text' } });
  for (let i = 0; i < 2; i++) post({ action: 'openLetter', token: her, id: 'letterPush1' }); // opening again: no second one
  assert.deepStrictEqual(hisPhone.got().map((n) => n.title), ['A new note from Manmony', 'Manmony opened your letter']);
  assert.strictEqual(herPhone.got().pop().title, 'Faris wrote you a letter');
  const all = JSON.stringify([herPhone.got(), hisPhone.got()]);
  assert.ok(!all.includes('private') && !all.includes('secret') && !all.includes('Open when bored'));
  // arrows: one row a day each with how many, and every save that adds some tells the other phone
  const shoot = (token, id, count) => post({ action: 'upsert', token, table: 'Arrows', row: { id, date: '2026-12-26', count } });
  const arrowsTold = (phone) => phone.got().filter((n) => /shot/.test(n.title)).map((n) => [n.title, n.body]);
  const first = shoot(faris, 'arrow-faris-2026-12-26', 1);
  assert.ok(first.ok && first.data.user === 'faris' && first.data.count === 1, JSON.stringify(first));
  assert.strictEqual(shoot(faris, 'arrow-faris-2026-12-26', 6).data.count, 6);
  assert.strictEqual(shoot(faris, 'arrow-faris-2026-12-26', 6).data.count, 6); // sent twice: counted once, told once
  assert.strictEqual(shoot(faris, 'arrow-faris-2026-12-26', 2).data.count, 6); // an old copy never lowers it
  assert.deepStrictEqual(arrowsTold(herPhone), [
    ['Faris shot an arrow at your heart 💘', 'The first one today 🏹'],
    ['Faris shot 5 arrows at your heart 💘', 'That makes 6 today 🏹'],
  ]);
  shoot(her, 'arrow-her-2026-12-26', 1);
  assert.deepStrictEqual(arrowsTold(hisPhone), [['Manmony shot an arrow at your heart 💘', 'The first one today 🏹']]);
  assert.strictEqual(shoot(her, 'arrow-faris-2026-12-26', 9).error, 'forbidden');
  assert.deepStrictEqual(post({ action: 'sync', token: her, since: '', arrows: true }).data.rows.Arrows.map((a) => [a.user, a.count]), [['faris', 6], ['her', 1]]);
  // the test goes to the person's own phone
  assert.strictEqual(post({ action: 'testNotify', token: her }).data.sent, true);
  assert.strictEqual(herPhone.got().pop().title, 'Notifications work 🎉');
  // The weekend reading reminder: her phone only, and nobody can send it from the app.
  const herCount = herPhone.got().length, hisCount = hisPhone.got().length;
  assert.strictEqual(gs.remindToRead_('2030-01-02'), null); // a Wednesday
  assert.strictEqual(gs.remindToRead_('2030-01-03').sent, true); // a Thursday
  assert.strictEqual(herPhone.got().length, herCount + 1);
  assert.strictEqual(hisPhone.got().length, hisCount);
  assert.strictEqual(post({ action: 'notify', token: faris, kind: 'reading', text: 4 }).error, 'bad_input');
  // Apple hiccups once: the second try gets through
  gs._pushCodes = [503];
  again('faris');
  assert.strictEqual(post({ action: 'notify', token: faris }).data.sent, true);
  // her phone's subscription is gone: the note still saves and the phone is forgotten
  gs._pushCodes = [410];
  assert.ok(post({ action: 'upsert', token: faris, table: 'Notes', row: { id: 'noteNotify2', type: 'note', text: 'hi' } }).ok);
  assert.strictEqual(post({ action: 'testNotify', token: her }).data.noDevice, true);
  // logging out stops them, but nobody can switch off the other's phone
  post({ action: 'pushUnsubscribe', token: her, endpoint: hisPhone.endpoint });
  assert.strictEqual(post({ action: 'testNotify', token: faris }).data.sent, true);
  post({ action: 'pushUnsubscribe', token: faris, endpoint: hisPhone.endpoint });
  assert.strictEqual(post({ action: 'testNotify', token: faris }).data.noDevice, true);
  assert.ok(!JSON.stringify(gs._sheets.PushLog._rows()).includes('dinner'));
});

check('no sessions, notes or reflections for a book or show the server does not have', () => {
  assert.strictEqual(post({ action: 'upsert', token: her, table: 'ReadingSessions', row: { bookId: 'ghost12345', date: '2026-12-12', minutes: 5 } }).error, 'not_found');
  assert.strictEqual(post({ action: 'upsert', token: her, table: 'BookNotes', row: { bookId: 'ghost12345', kind: 'note', text: 'x' } }).error, 'not_found');
  assert.strictEqual(post({ action: 'upsert', token: her, table: 'Reflections', row: { showId: 'ghost12345', scope: 'show', text: 'x' } }).error, 'not_found');
});

check('errors say where they came from', () => {
  const res = post({ action: 'upsert', token: her, table: 'Books', row: { title: 'x', shelf: 'nope' } });
  assert.strictEqual(res.error, 'bad_input');
  assert.match(res.detail, /^validateReadWatch core:\d+$/);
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
