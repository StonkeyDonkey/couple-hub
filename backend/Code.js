/**
 * Cupid — Apps Script web app. One doPost router (SPEC §7).
 * Pure logic lives in core.js; this file talks to Sheets, Drive and Script Properties.
 *
 * First time: run setup() once from the Apps Script editor (see docs/SETUP.md).
 */

var TZ = 'Africa/Cairo';

function doGet() {
  return json_({ ok: true, data: 'Cupid API is running' });
}

/** Where an error came from, e.g. "validateReadWatch core:612", so a message on the phone points at the cause. */
function errorWhere_(err) {
  var lines = String((err && err.stack) || '').split('\n');
  for (var i = 0; i < lines.length; i++) {
    var m = lines[i].match(/at (\S+) \(?(?:.*\/)?([\w.]+):(\d+)/);
    if (m && !/^(apiErr|apiError_|Error)$/.test(m[1])) return m[1] + ' ' + m[2].replace(/\.js$/, '') + ':' + m[3];
  }
  return '';
}

function doPost(e) {
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    return json_({ ok: true, data: route_(req) });
  } catch (err) {
    var code = err && err.code ? err.code : 'server_error';
    if (!err || !err.code) console.error(err && err.stack ? err.stack : err);
    var detail = errorWhere_(err) + (code === 'server_error' ? ' ' + String(err && err.message).slice(0, 160) : '');
    return json_({ ok: false, error: code, detail: detail.trim() || undefined });
  }
}

function route_(req) {
  switch (req.action) {
    case 'names': return publicNames(getConfig_());
    case 'login': return login_(req);
    case 'logout': return logout_(req);
    case 'sms': return sms_(req);
  }
  var user = auth_(req);
  switch (req.action) {
    case 'me': return { user: user, names: publicNames(getConfig_()) };
    case 'sync': return sync_(user, req);
    case 'upsert': return upsert_(user, req.table, req.row);
    case 'remove': return remove_(user, req.table, req.id);
    case 'react': return react_(user, req.table, req.id, req.emoji);
    case 'comment': return comment_(user, req.table, req.id, req.text);
    case 'uploadPhoto': return uploadPhoto_(user, req.base64, req.mime);
    case 'photo': return photo_(req.photoId);
    case 'copyBudgets': return copyBudgets_(user, req.month);
    case 'pasteSms': return pasteSms_(user, req.text);
    case 'review': return review_(user, req.id, req.as, req.categoryId, req.makeRule);
    case 'splitCash': return splitCash_(user, req.transactionId, req.parts);
    case 'balanceCheck': return balanceCheck_(user, req.actualBalance);
    case 'searchBooks': return searchBooks_(req.q);
    case 'searchShows': return searchShows_(req.q);
    case 'searchMovies': return searchMovies_(req.q);
    case 'importShow': return importShow_(user, req.tvmazeId);
    case 'openLetter': return openLetter_(user, req.id);
    case 'notify': return notify_(user, req.kind || 'heart', req.text);
    case 'notifySettings': return notifySettings_(user);
    case 'pushSubscribe': return pushSubscribe_(user, req.sub, req.device);
    case 'pushUnsubscribe': return pushUnsubscribe_(user, req.endpoint);
    case 'testNotify': return sendPush_(user, 'test', user);
    default: throw apiError_('unknown_action');
  }
}

// ---------- data actions ----------

function sync_(user, req) {
  ensureDefaultCategories_();
  var now = nowIso_(); // taken before reading, so nothing written meanwhile is missed next time
  var rows = {};
  SYNC_TABLES.forEach(function (t) {
    if (!canRead(user, t)) return;
    if (t === 'Arrows' && !req.arrows) return; // a phone still on the older app can't sync a table it doesn't know
    rows[t] = changedSince(readRows_(t), req.since).map(stripRowIndex_);
    // Sealed letters travel without their text (SPEC §4.4).
    if (t === 'Letters') rows[t] = rows[t].map(function (l) { return letterForUser(l, user); });
  });
  var cfg = getConfig_();
  return {
    now: now,
    rows: rows,
    config: { names: publicNames(cfg), startDate: startDayOf(cfg.startDate) }
  };
}

function upsert_(user, table, input) {
  var created = false;
  var arrowsBefore = 0;
  var saved = withLock_(function () {
    if (!input) throw apiError_('bad_input');
    var rows = readRows_(table, true);
    var existing = input.id ? findById_(rows, input.id) : null;
    if (!existing) existing = findNaturalMatch(table, rows, user, input);
    var row = buildUpsert(user, table, existing, input);
    // A session, note or reflection must belong to a book or show the server really has.
    var parent = PARENT_OF[table];
    if (parent && !existing) {
      var p = findById_(readRows_(parent.table, true), row[parent.field]);
      if (!p || p.deleted) throw apiError_('not_found');
    }
    created = !existing;
    if (table === 'Arrows' && existing) arrowsBefore = existing.count;
    return stripRowIndex_(saveRow_(table, row, existing));
  });
  if (created && table === 'Notes') sendPush_(partnerOfUser(user), saved.type === 'memory' ? 'memory' : 'note', user);
  if (created && table === 'Letters') sendPush_(partnerOfUser(user), 'letter', user);
  if (table === 'Arrows' && saved.count > arrowsBefore) {
    sendPush_(partnerOfUser(user), 'arrow', user, { added: saved.count - arrowsBefore, today: saved.count });
  }
  return saved;
}

function remove_(user, table, id) {
  return withLock_(function () {
    var existing = findById_(readRows_(table, true), id);
    if (!existing) throw apiError_('not_found');
    if (!canRemove(user, table, existing)) throw apiError_('forbidden');
    var row = Object.assign({}, existing, { deleted: true });
    if (table === 'Transactions') {
      // Deleting an InstaPay received also removes the income it created.
      readRows_('Income', true).filter(function (i) { return i.transactionId === id && !i.deleted; }).forEach(function (i) {
        saveRow_('Income', Object.assign({}, i, { deleted: true }), i);
      });
    }
    return stripRowIndex_(saveRow_(table, row, existing));
  });
}

function openLetter_(user, id) {
  var firstTime = false;
  var opened = withLock_(function () {
    var existing = findById_(readRows_('Letters', true), id);
    var today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
    var row = planOpenLetter(existing, user, today, nowIso_());
    firstTime = row !== existing;
    return stripRowIndex_(firstTime ? saveRow_('Letters', row, existing) : existing);
  });
  if (firstTime) sendPush_(opened.author, 'letterOpened', user);
  return opened;
}

// ---------- notifications (web push, free) ----------
// Each phone that taps "Turn on notifications" gives us a subscription: a private address at
// Apple plus keys. We encrypt the notification for it (webPushLib.js), Apple delivers it.
var APP_URL = 'https://stonkeydonkey.github.io/couple-hub/';
// Only real push services, so the server can't be pointed at some other address.
var PUSH_ENDPOINT = /^(https:\/\/(?:(?:[\w-]+\.)*push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w.-]+\.notify\.windows\.com))\/\S+$/;
var MAX_DEVICES = 5;

/** n (up to 64) random bytes. getUuid is Apps Script's only secure random source. */
function randomBytes_(n) {
  var out = [];
  while (out.length < n) {
    out = out.concat(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid(), Utilities.Charset.UTF_8));
  }
  return out.slice(0, n).map(function (b) { return b & 255; });
}

/** Our sender keys, made once. Changing them would silence every phone until it subscribes again. */
function pushKeys_() {
  var props = PropertiesService.getScriptProperties();
  var read = function () { return JSON.parse(props.getProperty('PUSH_KEYS') || 'null'); };
  return read() || withLock_(function () {
    var keys = read() || WebPush.makeKeys(randomBytes_(48));
    props.setProperty('PUSH_KEYS', JSON.stringify(keys));
    return keys;
  });
}

function pushSubs_() {
  return JSON.parse(PropertiesService.getScriptProperties().getProperty('PUSH_SUBS') || '[]');
}

/** Changes the list of subscribed phones; change(list) returns the new list. Call outside withLock_. */
function changePushSubs_(change) {
  withLock_(function () {
    PropertiesService.getScriptProperties().setProperty('PUSH_SUBS', JSON.stringify(change(pushSubs_())));
  });
}

function notifySettings_(user) {
  return { key: pushKeys_().pub, partnerOn: pushSubs_().some(function (s) { return s.user !== user; }) };
}

/** Remembers this phone. The app calls it at every start, so a lost subscription repairs itself. */
function pushSubscribe_(user, sub, device) {
  var keys = (sub && sub.keys) || {};
  var endpoint = String((sub && sub.endpoint) || '');
  if (endpoint.length > 600 || !PUSH_ENDPOINT.test(endpoint) || !WebPush.validKeys(keys.p256dh, keys.auth)) throw apiError_('bad_input');
  var known = pushSubs_().some(function (s) { return s.endpoint === endpoint && s.user === user && s.p256dh === keys.p256dh && s.auth === keys.auth; });
  if (known) return null;
  changePushSubs_(function (list) {
    var rest = list.filter(function (s) { return s.endpoint !== endpoint; });
    var mine = rest.filter(function (s) { return s.user === user; });
    mine.push({ user: user, endpoint: endpoint, p256dh: keys.p256dh, auth: keys.auth, device: String(device || '').slice(0, 20), at: nowIso_() });
    return rest.filter(function (s) { return s.user !== user; }).concat(mine.slice(-MAX_DEVICES));
  });
  return null;
}

function pushUnsubscribe_(user, endpoint) {
  changePushSubs_(function (list) { return list.filter(function (s) { return s.user !== user || s.endpoint !== endpoint; }); });
  return null;
}

/**
 * Sends one notification to every phone a person turned notifications on for.
 * Never throws for a delivery problem: the note or letter it is about is already saved.
 * Returns { sent, code, noDevice }: code is the push service's answer (0 = none).
 */
function sendPush_(to, kind, from, text) {
  var n = buildNotification(kind, from, publicNames(getConfig_()), text);
  // Apple's "declarative" shape: the iPhone shows it by itself; push-sw.js shows it elsewhere.
  var body = JSON.stringify({ web_push: 8030, notification: { title: n.title, body: n.message, navigate: APP_URL } });
  var result = { sent: false, code: 0, noDevice: true };
  var gone = [];
  try {
    pushSubs_().forEach(function (sub) {
      if (sub.user !== to) return;
      result.noDevice = false;
      var started = Date.now();
      var r = deliver_(sub, body);
      if (r.ok) result.sent = true;
      if (r.ok || !result.sent) result.code = r.code;
      if (r.code === 404 || r.code === 410) gone.push(sub.endpoint); // notifications were turned off there
      logPush_([nowIso_(), from, kind, r.ok ? 'yes' : 'no', r.code, r.tries, Date.now() - started, '', sub.device, r.error]);
    });
    if (gone.length) changePushSubs_(function (list) { return list.filter(function (s) { return gone.indexOf(s.endpoint) < 0; }); });
  } catch (e) { console.error(e && e.stack ? e.stack : e); }
  return result;
}

function deliver_(sub, body) {
  var r = { ok: false, code: 0, tries: 0, error: '' };
  while (r.tries < 2 && !r.ok) {
    if (r.tries++) Utilities.sleep(800);
    try {
      var sealed = WebPush.encrypt(body, sub.p256dh, sub.auth, WebPush.makeKeys(randomBytes_(48)), randomBytes_(16));
      var res = UrlFetchApp.fetch(sub.endpoint, {
        method: 'post', muteHttpExceptions: true, contentType: 'application/octet-stream',
        headers: { Authorization: vapidHeader_(sub.endpoint.match(PUSH_ENDPOINT)[1]), 'Content-Encoding': 'aes128gcm', TTL: '86400', Urgency: 'high' },
        payload: Array.from(sealed, function (b) { return b > 127 ? b - 256 : b; }) // Apps Script bytes are signed
      });
      r.code = res.getResponseCode();
      r.ok = r.code >= 200 && r.code < 300;
      r.error = r.ok ? '' : String(res.getContentText()).slice(0, 200);
    } catch (e) { r.code = 0; r.error = String(e && e.message).slice(0, 200); }
    if (r.code >= 400 && r.code < 500 && r.code !== 429) break; // asking again won't help
  }
  return r;
}

/** Signed for 12 hours and reused for 6: Apple asks senders not to make a new one each time. */
function vapidHeader_(audience) {
  var cache = CacheService.getScriptCache();
  var header = cache.get('vapid_' + audience);
  if (!header) {
    header = WebPush.vapid(audience, APP_URL, Math.floor(Date.now() / 1000) + 43200, pushKeys_());
    cache.put('vapid_' + audience, header, 21600);
  }
  return header;
}

/** How each send went, in a private "PushLog" tab. Only the kind of notification, never its words. */
function logPush_(row) {
  withLock_(function () {
    var sh = ss_().getSheetByName('PushLog');
    if (!sh) {
      sh = ss_().insertSheet('PushLog');
      sh.appendRow(['time', 'from', 'what', 'ok', 'code', 'tries', 'ms', 'online', 'app', 'error']);
      sh.setFrozenRows(1);
    }
    sh.appendRow(row);
  });
}

/** The heart button and its menu (hugs, kisses, a typed message): at most one every 10 seconds per person. */
function notify_(user, kind, text) {
  if (!LOVE_KINDS[kind] && kind !== 'custom') throw apiError_('bad_input');
  if (kind === 'custom') cleanLoveText(text); // refuses an empty typed message
  var cache = CacheService.getScriptCache();
  var key = 'heart_' + user;
  if (cache.get(key)) return { tooSoon: true };
  cache.put(key, '1', 10);
  var r = sendPush_(partnerOfUser(user), kind, user, text);
  if (!r.sent) cache.remove(key); // it didn't go out, so trying again is fine
  return r;
}

/**
 * Run every evening by a trigger made in the Apps Script editor (docs/SETUP.md). A trigger made
 * in code would need a new Google permission, and the app would stop until it was granted.
 */
function readingReminder() {
  remindToRead_(Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'));
}

function remindToRead_(today) {
  var weekday = readingReminderDay(today, readRows_('ReadingSessions'));
  return weekday === null ? null : sendPush_('her', 'reading', 'her', weekday);
}

// ---------- Read and Watch ----------

function fetchJson_(url) {
  var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { 'User-Agent': 'OurHub/1.0 (private app)' } });
  if (res.getResponseCode() !== 200) throw apiError_('lookup_failed');
  return JSON.parse(res.getContentText());
}

function searchQuery_(q) {
  q = String(q || '').trim().slice(0, 100);
  if (q.length < 2) throw apiError_('bad_input');
  return encodeURIComponent(q);
}

function searchBooks_(q) {
  return parseOpenLibrary(fetchJson_('https://openlibrary.org/search.json?limit=12&fields=key,title,author_name,cover_i,number_of_pages_median,first_publish_year&q=' + searchQuery_(q)));
}

function searchShows_(q) {
  return parseTvmazeSearch(fetchJson_('https://api.tvmaze.com/search/shows?q=' + searchQuery_(q)));
}

/** Only pages with a film info box; Arabic titles work too, because the articles mention them. */
function searchMovies_(q) {
  return parseWikipediaFilms(fetchJson_('https://en.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=12' +
    '&prop=pageimages%7Cdescription&piprop=thumbnail&pithumbsize=330&pilicense=any&gsrsearch=' +
    encodeURIComponent('hastemplate:"Infobox film" ') + searchQuery_(q)));
}

/** Pulls in a show and all its episodes once (again later = only the new episodes). */
function importShow_(user, tvmazeId) {
  if (!canWrite(user, 'Shows', 'write')) throw apiError_('forbidden');
  var id = Number(tvmazeId);
  if (!(id > 0) || Math.floor(id) !== id) throw apiError_('bad_input');
  var json = fetchJson_('https://api.tvmaze.com/shows/' + id + '?embed=episodes');
  return withLock_(function () {
    var existing = readRows_('Shows', true).filter(function (s) { return !s.deleted && Number(s.tvmazeId) === id; })[0] || null;
    var plan = planShowImport(json, existing, readRows_('Episodes', true), newId_);
    if (plan.show) saveRow_('Shows', plan.show, null);
    appendRows_('Episodes', plan.episodes);
    return { showId: plan.showId, added: plan.episodes.length };
  });
}

// ---------- bank SMS ----------

/** From her Shortcut. Uses its own token, not a login. */
function sms_(req) {
  var expected = PropertiesService.getScriptProperties().getProperty('SMS_TOKEN');
  if (!expected || !req.token || !safeEqual(String(req.token), expected)) throw apiError_('unauthorized');
  return ingestSms_(req.text, parseReceivedAt(req.receivedAt, Date.now()), 'sms');
}

/** "Paste SMS" button in the app, for when the Shortcut didn't fire. */
function pasteSms_(user, text) {
  if (user !== 'her') throw apiError_('forbidden');
  return ingestSms_(text, new Date(), 'paste');
}

function ingestSms_(text, receivedAt, source) {
  text = String(text || '').slice(0, 2000);
  if (!text.trim()) throw apiError_('bad_input');
  var parsed = parseNbeSms(text, receivedAt);
  return withLock_(function () {
    if (!parsed.ok) {
      appendRow_('Unparsed', { receivedAt: nowIso_(), raw: text, resolved: false });
      return { status: 'unparsed' };
    }
    ensureDefaultCategories_();
    var plan = planSmsIngest(parsed, {
      categories: readRows_('Categories', true), rules: readRows_('Rules', true),
      transactions: readRows_('Transactions', true),
      today: Utilities.formatDate(receivedAt, TZ, 'yyyy-MM-dd'), nowTime: Utilities.formatDate(receivedAt, TZ, 'HH:mm'),
      source: source, newId: newId_
    });
    if (plan.duplicate) return { status: 'duplicate', id: plan.duplicate };
    saveRow_('Transactions', plan.tx, null);
    if (plan.fee) saveRow_('Transactions', plan.fee, null);
    if (plan.income) saveRow_('Income', plan.income, null);
    return { status: 'saved', id: plan.tx.id, kind: plan.tx.kind, amount: plan.tx.amount, needsReview: plan.tx.needsReview, fee: plan.tx.hiddenFee };
  });
}

function review_(user, id, as, categoryId, makeRule) {
  if (!canWrite(user, 'Transactions', 'write')) throw apiError_('forbidden');
  return withLock_(function () {
    var txs = readRows_('Transactions', true);
    var existing = findById_(txs, id);
    if (!existing || existing.deleted) throw apiError_('not_found');
    var cats = readRows_('Categories', true);
    var cash = cats.filter(function (c) { return c.system && c.name === 'Cash to sort'; })[0];
    if (as === 'categorize' && !findById_(cats, categoryId)) throw apiError_('bad_input');
    var saved = saveRow_('Transactions', applyReview(existing, as, categoryId, cash ? cash.id : ''), existing);
    var updated = [stripRowIndex_(saved)];
    if (makeRule) {
      var rule = ruleFor(existing, as === 'cash' ? (cash ? cash.id : '') : categoryId, user);
      if (rule && rule.categoryId) {
        var rules = readRows_('Rules', true);
        var old = findRule(rules, existing);
        saveRow_('Rules', old ? Object.assign({}, old, { categoryId: rule.categoryId }) : rule, old);
        // Sort the other waiting items from the same person or shop the same way.
        txs.filter(function (t) {
          return t.id !== id && !t.deleted && t.needsReview && t.kind !== 'atm' && findRule([rule], t);
        }).forEach(function (t) {
          var as2 = as === 'cash' && t.maybeCash ? 'cash' : 'categorize';
          if (as2 === 'categorize' && as === 'cash') return;
          updated.push(stripRowIndex_(saveRow_('Transactions', applyReview(t, as2, rule.categoryId, cash ? cash.id : ''), t)));
        });
      }
    }
    return updated;
  });
}

function splitCash_(user, transactionId, parts) {
  if (!canWrite(user, 'Transactions', 'write')) throw apiError_('forbidden');
  return withLock_(function () {
    var txs = readRows_('Transactions', true);
    var parent = findById_(txs, transactionId);
    var now = new Date();
    var rows = planSplit(parent, txs, parts, Utilities.formatDate(now, TZ, 'yyyy-MM-dd'), Utilities.formatDate(now, TZ, 'HH:mm'));
    var saved = rows.map(function (r) { return stripRowIndex_(saveRow_('Transactions', r, null)); });
    if (parent.needsReview) saved.push(stripRowIndex_(saveRow_('Transactions', Object.assign({}, parent, { needsReview: false }), parent)));
    return saved;
  });
}

function balanceCheck_(user, actualBalance) {
  if (!canWrite(user, 'BalanceChecks', 'write')) throw apiError_('forbidden');
  return withLock_(function () {
    var now = new Date();
    var plan = planBalanceCheck(actualBalance, lastBalanceRow(readRows_('Transactions', true)),
      Utilities.formatDate(now, TZ, 'yyyy-MM-dd'), Utilities.formatDate(now, TZ, 'HH:mm'));
    var check = stripRowIndex_(saveRow_('BalanceChecks', plan.check, null));
    var tx = plan.untracked ? stripRowIndex_(saveRow_('Transactions', plan.untracked, null)) : null;
    return { check: check, transaction: tx };
  });
}

function react_(user, table, id, emoji) {
  if (!canWrite(user, table, 'react')) throw apiError_('forbidden');
  return withLock_(function () {
    var existing = findById_(readRows_(table, true), id);
    if (!existing || existing.deleted) throw apiError_('not_found');
    var row = Object.assign({}, existing, { reactions: toggleReaction(existing.reactions, user, emoji) });
    return stripRowIndex_(saveRow_(table, row, existing));
  });
}

function comment_(user, table, id, text) {
  if (!canWrite(user, table, 'comment')) throw apiError_('forbidden');
  return withLock_(function () {
    var existing = findById_(readRows_(table, true), id);
    if (!existing || existing.deleted) throw apiError_('not_found');
    var field = commentField(table);
    var row = Object.assign({}, existing);
    row[field] = addComment(existing[field], user, text, newId_(), nowIso_());
    return stripRowIndex_(saveRow_(table, row, existing));
  });
}

/** Fills the Categories tab with the default envelopes the first time it is needed. */
function ensureDefaultCategories_() {
  if (readRows_('Categories').length) return;
  withLock_(function () {
    if (readRows_('Categories', true).length) return;
    defaultCategoryRows().forEach(function (r) { saveRow_('Categories', r, null); });
  });
}

function copyBudgets_(user, month) {
  if (!canWrite(user, 'Budgets', 'write') || !/^\d{4}-\d{2}$/.test(month || '')) throw apiError_('forbidden');
  return withLock_(function () {
    return budgetsToCopy(readRows_('Budgets', true), month).map(function (b) {
      return stripRowIndex_(saveRow_('Budgets', buildUpsert(user, 'Budgets', null, b), null));
    });
  });
}

var PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function uploadPhoto_(user, base64, mime) {
  if (PHOTO_TYPES.indexOf(mime) < 0 || !base64) throw apiError_('bad_input');
  var folderId = PropertiesService.getScriptProperties().getProperty('PHOTOS_FOLDER_ID');
  var name = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd_HHmmss') + '_' + user + '.jpg';
  var blob = Utilities.newBlob(Utilities.base64Decode(base64), mime, name);
  return { photoId: DriveApp.getFolderById(folderId).createFile(blob).getId() };
}

function photo_(photoId) {
  var folderId = PropertiesService.getScriptProperties().getProperty('PHOTOS_FOLDER_ID');
  var file;
  try { file = DriveApp.getFileById(String(photoId)); } catch (e) { throw apiError_('not_found'); }
  // Only files in our photos folder, never anything else in Drive.
  var parents = file.getParents();
  var ok = false;
  while (parents.hasNext()) if (parents.next().getId() === folderId) ok = true;
  if (!ok) throw apiError_('not_found');
  var blob = file.getBlob();
  return { mime: blob.getContentType(), base64: Utilities.base64Encode(blob.getBytes()) };
}

// ---------- auth ----------

function login_(req) {
  var user = req.user;
  if (USERS.indexOf(user) < 0 || !isValidPinFormat(req.pin)) throw apiError_('wrong_pin');
  var props = PropertiesService.getScriptProperties();
  var expected = props.getProperty(user === 'faris' ? 'FARIS_PIN' : 'HER_PIN');
  if (!expected) throw apiError_('not_configured');

  var cache = CacheService.getScriptCache();
  var key = 'pin_tries_' + user;
  var state = JSON.parse(cache.get(key) || 'null');
  var now = Date.now();
  if (isLocked(state, now)) throw apiError_('locked');

  if (!safeEqual(String(req.pin), String(expected).trim())) {
    var next = recordWrongPin(state, now);
    cache.put(key, JSON.stringify(next), 60 * 60);
    throw apiError_(isLocked(next, now) ? 'locked' : 'wrong_pin');
  }
  cache.remove(key);

  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  withLock_(function () {
    appendRow_('Sessions', {
      tokenHash: sha256_(token), user: user,
      deviceLabel: String(req.deviceLabel || '').slice(0, 80), lastSeenAt: nowIso_()
    });
  });
  return { token: token, names: publicNames(getConfig_()) };
}

/** Returns 'faris' or 'her' for a valid token, otherwise throws 'unauthorized'. */
function auth_(req) {
  if (!req.token) throw apiError_('unauthorized');
  var hash = sha256_(req.token);
  var sheet = sheet_('Sessions');
  var values = sheet.getDataRange().getValues();
  var header = values[0];
  var hCol = header.indexOf('tokenHash');
  var uCol = header.indexOf('user');
  var dCol = header.indexOf('deleted');
  var seenCol = header.indexOf('lastSeenAt');
  for (var r = 1; r < values.length; r++) {
    if (values[r][hCol] === hash && !isTrue(values[r][dCol])) {
      // Update "last seen" at most once an hour to keep requests fast.
      var last = Date.parse(cellToText_(values[r][seenCol])) || 0;
      if (Date.now() - last > 60 * 60 * 1000) sheet.getRange(r + 1, seenCol + 1).setValue(nowIso_());
      return values[r][uCol];
    }
  }
  throw apiError_('unauthorized');
}

function logout_(req) {
  if (!req.token) return null;
  var hash = sha256_(req.token);
  withLock_(function () {
    var sheet = sheet_('Sessions');
    var values = sheet.getDataRange().getValues();
    var header = values[0];
    for (var r = 1; r < values.length; r++) {
      if (values[r][header.indexOf('tokenHash')] === hash) {
        sheet.getRange(r + 1, header.indexOf('deleted') + 1).setValue('true');
        sheet.getRange(r + 1, header.indexOf('updatedAt') + 1).setValue(nowIso_());
      }
    }
  });
  return null;
}

// ---------- sheet helpers ----------

var spreadsheet__ = null;
function ss_() {
  if (!spreadsheet__) {
    var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
    if (!id) throw apiError_('not_configured');
    spreadsheet__ = SpreadsheetApp.openById(id);
  }
  return spreadsheet__;
}

function sheet_(name) {
  var s = ss_().getSheetByName(name);
  if (!s && name === 'Arrows') s = addArrowsTab_();
  if (!s) throw apiError_('missing_tab_' + name);
  return s;
}

/** Arrows came after the live Sheet was set up. No lock: callers may hold it, and doing this twice is harmless. */
function addArrowsTab_() {
  var s;
  try { s = ss_().insertSheet('Arrows'); } catch (e) { s = ss_().getSheetByName('Arrows'); } // the other phone was first
  var cols = tableColumns('Arrows');
  if (s) s.getRange(1, 1, 1, cols.length).setValues([cols]);
  return s;
}

/** Raw objects (header -> cell). Used for Config and other private tabs. */
function readTable_(name) {
  return rowsToObjects(sheet_(name).getDataRange().getValues().map(function (r) { return r.map(cellToText_); }));
}

function getConfig_() {
  return configFromRows(readTable_('Config'));
}

var rowsCache__ = {};
/** Decoded rows with _row = sheet row number. fresh=true re-reads (inside a lock). */
function readRows_(name, fresh) {
  if (rowsCache__[name] && !fresh) return rowsCache__[name];
  var values = sheet_(name).getDataRange().getValues();
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var o = {};
    for (var c = 0; c < values[0].length; c++) if (values[0][c]) o[values[0][c]] = cellToText_(values[r][c]);
    if (!o.id) continue;
    var d = decodeRow(o);
    d._row = r + 1;
    rows.push(d);
  }
  rowsCache__[name] = rows;
  return rows;
}

function findById_(rows, id) {
  return rows.filter(function (r) { return r.id === id; })[0] || null;
}

function stripRowIndex_(row) {
  var out = Object.assign({}, row);
  delete out._row;
  return out;
}

/** Inserts (existing=null) or overwrites a row. Sets id and timestamps. */
function saveRow_(table, row, existing) {
  var sheet = sheet_(table);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  // Columns added to TABLES later appear in the Sheet by themselves.
  var missing = tableColumns(table).filter(function (c) { return header.indexOf(c) < 0; });
  if (missing.length) {
    sheet.getRange(1, header.length + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
    header = header.concat(missing);
  }
  var now = nowIso_();
  row = Object.assign({}, row);
  if (!row.id) row.id = newId_();
  row.createdAt = existing ? existing.createdAt : now;
  row.updatedAt = now;
  row.deleted = !!row.deleted;
  var rowNum = existing ? existing._row : sheet.getLastRow() + 1;
  var range = sheet.getRange(rowNum, 1, 1, header.length);
  range.setNumberFormat('@');
  range.setValues([header.map(function (h) { return h ? encodeValue(h, row[h]) : ''; })]);
  delete rowsCache__[table];
  return row;
}

function appendRow_(table, obj) {
  return saveRow_(table, obj, null);
}

/** Many new rows in one write (a show can have hundreds of episodes). */
function appendRows_(table, rows) {
  if (!rows.length) return [];
  saveRow_(table, rows[0], null); // also adds any missing header columns
  if (rows.length === 1) return rows;
  var sheet = sheet_(table);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var now = nowIso_();
  var values = rows.slice(1).map(function (r) {
    var row = Object.assign({}, r, { id: r.id || newId_(), createdAt: now, updatedAt: now, deleted: false });
    return header.map(function (h) { return h ? encodeValue(h, row[h]) : ''; });
  });
  var range = sheet.getRange(sheet.getLastRow() + 1, 1, values.length, header.length);
  range.setNumberFormat('@');
  range.setValues(values);
  delete rowsCache__[table];
  return rows;
}

/** Sheets may hand back Date objects for date-looking cells; turn them back into text. */
function cellToText_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, "yyyy-MM-dd'T'HH:mm:ssXXX");
  return v;
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

// ---------- small utilities ----------

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function apiError_(code) {
  var e = new Error(code);
  e.code = code;
  return e;
}

function nowIso_() {
  return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ssXXX");
}

function newId_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 12);
}

function sha256_(text) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

// ---------- one-time setup (run from the editor) ----------

/**
 * Creates the data Sheet (one tab per table), the private photos folder and the SMS token.
 * Safe to run again: it only adds what is missing.
 */
function setup() {
  var props = PropertiesService.getScriptProperties();
  var ss;
  var sheetId = props.getProperty('SHEET_ID');
  if (sheetId) {
    ss = SpreadsheetApp.openById(sheetId);
  } else {
    ss = SpreadsheetApp.create('Our Hub data');
    props.setProperty('SHEET_ID', ss.getId());
  }
  ss.setSpreadsheetTimeZone(TZ);

  Object.keys(TABLES).forEach(function (name) {
    var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
    var cols = tableColumns(name);
    var lastCol = sheet.getLastColumn();
    var existing = lastCol ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];
    var missing = cols.filter(function (c) { return existing.indexOf(c) < 0; });
    if (missing.length) {
      sheet.getRange(1, existing.length + 1, 1, missing.length).setValues([missing]);
    }
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, sheet.getLastColumn()).setFontWeight('bold');
  });
  var blank = ss.getSheetByName('Sheet1');
  if (blank && ss.getSheets().length > 1) ss.deleteSheet(blank);

  var folderId = props.getProperty('PHOTOS_FOLDER_ID');
  if (!folderId) {
    folderId = DriveApp.createFolder('Our Hub photos').getId();
    props.setProperty('PHOTOS_FOLDER_ID', folderId);
  }
  if (!props.getProperty('SMS_TOKEN')) {
    props.setProperty('SMS_TOKEN', Utilities.getUuid().replace(/-/g, ''));
  }

  spreadsheet__ = ss;
  var cfgSheet = ss.getSheetByName('Config');
  var cfg = configFromRows(rowsToObjects(cfgSheet.getDataRange().getValues()));
  DEFAULT_CONFIG.forEach(function (pair) {
    if (!(pair[0] in cfg)) {
      appendRow_('Config', { key: pair[0], value: pair[0] === 'photosFolderId' ? folderId : pair[1] });
    }
  });

  var pinsSet = props.getProperty('FARIS_PIN') && props.getProperty('HER_PIN');
  console.log('Setup done. Sheet: ' + ss.getUrl());
  console.log(pinsSet ? 'PINs are set.' : 'Now add FARIS_PIN and HER_PIN in Project Settings → Script Properties.');
}
