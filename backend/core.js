/**
 * Plain business logic for the Apps Script back end.
 * No Apps Script services are used here, so this file also runs in Node for tests.
 */

var COMMON_COLUMNS = ['id', 'createdAt', 'updatedAt', 'deleted'];

// In Apps Script every file shares one global scope, so detectHiddenFee comes from
// nbeSmsParser.js. In Node (tests) it has to be required.
if (typeof module !== 'undefined' && typeof detectHiddenFee === 'undefined') {
  var detectHiddenFee = require('./nbeSmsParser.js').detectHiddenFee;
}

// One Sheet tab per table (SPEC §6). Common columns are added in front.
var TABLES = {
  Config: ['key', 'value'],
  Sessions: ['tokenHash', 'user', 'deviceLabel', 'lastSeenAt'],
  Notes: ['author', 'type', 'text', 'sticker', 'photoId', 'memoryDate', 'pinned', 'reactions', 'replies'],
  Dates: ['title', 'date', 'emoji', 'repeatsYearly', 'kind'],
  Letters: ['author', 'title', 'unlockType', 'unlockDate', 'body', 'openedAt'],
  Moods: ['user', 'date', 'mood', 'note'],
  Arrows: ['user', 'date', 'count'],
  Categories: ['name', 'emoji', 'color', 'sortOrder', 'system', 'archived'],
  Budgets: ['month', 'categoryId', 'limit'],
  Income: ['month', 'amount', 'source', 'note', 'transactionId'],
  Transactions: ['dedupeKey', 'source', 'kind', 'direction', 'amount', 'date', 'time', 'merchant',
    'counterparty', 'counterpartyDisplay', 'categoryId', 'note', 'cardLast4', 'reference',
    'balanceAfter', 'hiddenFee', 'maybeCash', 'needsReview', 'parentId', 'reactions', 'comments', 'raw'],
  Rules: ['field', 'pattern', 'categoryId', 'createdBy'],
  BalanceChecks: ['date', 'actualBalance', 'lastKnownBalance', 'difference'],
  Unparsed: ['receivedAt', 'raw', 'resolved'],
  Books: ['title', 'author', 'coverUrl', 'totalPages', 'currentPage', 'shelf', 'startedAt',
    'finishedAt', 'rating', 'reflection', 'reactions', 'comments'],
  ReadingSessions: ['bookId', 'date', 'minutes', 'fromPage', 'toPage', 'note'],
  BookNotes: ['bookId', 'page', 'kind', 'text'],
  Shows: ['tvmazeId', 'title', 'posterUrl', 'status', 'rating', 'kind'],
  Episodes: ['showId', 'season', 'number', 'title', 'airdate', 'watchedAt'],
  Reflections: ['showId', 'scope', 'season', 'number', 'text', 'rating', 'emoji', 'reactions', 'comments'],
  Todos: ['text', 'list', 'due', 'priority', 'done', 'doneAt']
};

function tableColumns(table) {
  return COMMON_COLUMNS.concat(TABLES[table]);
}

var USERS = ['faris', 'her'];

// Her personal tools: Faris may read them but only react/comment (SPEC §3).
var HER_TABLES = ['Categories', 'Budgets', 'Income', 'Transactions', 'Rules', 'BalanceChecks',
  'Books', 'ReadingSessions', 'BookNotes', 'Shows', 'Episodes', 'Reflections', 'Todos'];
var SHARED_TABLES = ['Notes', 'Dates', 'Letters', 'Moods', 'Arrows'];
// Never readable or writable through the generic API.
var PRIVATE_TABLES = ['Config', 'Sessions', 'Unparsed'];

function canRead(user, table) {
  if (USERS.indexOf(user) < 0 || !TABLES[table]) return false;
  if (table === 'Unparsed') return user === 'faris'; // he checks parser misses
  return PRIVATE_TABLES.indexOf(table) < 0;
}

/** action: 'write' (upsert/remove) or 'react' / 'comment'. */
function canWrite(user, table, action) {
  if (!canRead(user, table) || PRIVATE_TABLES.indexOf(table) >= 0) return false;
  if (SHARED_TABLES.indexOf(table) >= 0) return true;
  if (HER_TABLES.indexOf(table) >= 0) {
    if (user === 'her') return true;
    return action === 'react' || action === 'comment';
  }
  return false;
}

// ---------- money ----------
var DEFAULT_CATEGORIES = [
  ['Food & Drinks', '🍔', '#ffadad'], ['Groceries', '🛒', '#ffd6a5'], ['Transport', '🚕', '#fdffb6'],
  ['Health', '💊', '#caffbf'], ['Phone & Internet', '📱', '#9bf6ff'], ['Shopping', '🛍️', '#a0c4ff'],
  ['Subscriptions', '🔁', '#bdb2ff'], ['Personal care', '💅', '#ffc6ff'], ['Gifts', '🎁', '#ffb3c8'],
  ['Going out', '🎉', '#f7c6d4'], ['Education', '📚', '#b5ead7'], ['Other', '✨', '#e2e2e2']
];
var SYSTEM_CATEGORIES = [['Cash to sort', '💵', '#d8f3dc'], ['Bank fees', '🏦', '#dee2e6']];

/** Rows to create when the Categories tab is empty. */
function defaultCategoryRows() {
  var rows = DEFAULT_CATEGORIES.map(function (c, i) {
    return { name: c[0], emoji: c[1], color: c[2], sortOrder: i + 1, system: false, archived: false };
  });
  return rows.concat(SYSTEM_CATEGORIES.map(function (c, i) {
    return { name: c[0], emoji: c[1], color: c[2], sortOrder: 100 + i, system: true, archived: false };
  }));
}

/**
 * "New month copies last month's limits": the limits of the latest earlier month that has
 * any, for categories not set yet in `month`.
 */
function budgetsToCopy(budgets, month) {
  var live = budgets.filter(function (b) { return !b.deleted; });
  var earlier = live.map(function (b) { return b.month; }).filter(function (m) { return m < month; }).sort();
  if (!earlier.length) return [];
  var from = earlier[earlier.length - 1];
  var already = live.filter(function (b) { return b.month === month; }).map(function (b) { return b.categoryId; });
  return live.filter(function (b) { return b.month === from && already.indexOf(b.categoryId) < 0; })
    .map(function (b) { return { month: month, categoryId: b.categoryId, limit: b.limit }; });
}

// ---------- bank SMS pipeline (SPEC §5) ----------

/** Rule patterns and merchant names are compared case- and spacing-insensitively. */
function normKey(s) {
  return String(s || '').toUpperCase().replace(/\s+/g, ' ').trim();
}

function categoryByName(categories, name) {
  return categories.filter(function (c) { return !c.deleted && c.name === name; })[0] || null;
}

/** The field a rule should match for this transaction: the person for transfers, else the merchant. */
function ruleField(tx) {
  return tx.counterparty ? 'counterparty' : 'merchant';
}

function findRule(rules, tx) {
  var field = ruleField(tx);
  var key = normKey(tx[field]);
  if (!key) return null;
  return rules.filter(function (r) { return !r.deleted && r.field === field && normKey(r.pattern) === key; })[0] || null;
}

/**
 * Latest transaction that carries a balance ("last known balance").
 * upTo ("YYYY-MM-DD HH:MM", optional): only rows at or before that moment, so an SMS that
 * arrives late is compared with the balance just before it, not with newer ones.
 */
function lastBalanceRow(transactions, upTo) {
  var withBal = transactions.filter(function (t) {
    return !t.deleted && t.balanceAfter !== null && t.balanceAfter !== undefined && t.balanceAfter !== '' &&
      (!upTo || (t.date + ' ' + (t.time || '')) <= upTo);
  });
  withBal.sort(function (a, b) {
    return (a.date + ' ' + (a.time || '')).localeCompare(b.date + ' ' + (b.time || '')) || String(a.createdAt).localeCompare(String(b.createdAt));
  });
  return withBal.length ? withBal[withBal.length - 1] : null;
}

/**
 * Decides what to save for one parsed SMS. Pure: the caller does the saving.
 *   parsed: result of parseNbeSms (ok: true)
 *   ctx: { categories, rules, transactions, today, nowTime, source: 'sms' | 'paste', newId }
 * Returns { duplicate: existingId } or { tx, fee, income } (fee/income may be null).
 */
function planSmsIngest(parsed, ctx) {
  var dup = ctx.transactions.filter(function (t) { return t.dedupeKey === parsed.dedupeKey; })[0];
  if (dup) return { duplicate: dup.id };

  // Copy, so detectHiddenFee can relabel without touching the caller's object.
  var p = JSON.parse(JSON.stringify(parsed));
  var cashCat = categoryByName(ctx.categories, 'Cash to sort');
  var feeCat = categoryByName(ctx.categories, 'Bank fees');
  var fee = p.date ? detectHiddenFee(lastBalanceRow(ctx.transactions, p.date + ' ' + (p.time || '23:59')), p) : null;

  var rule = findRule(ctx.rules, p);
  var categoryId = '';
  if (rule) categoryId = rule.categoryId;
  else if (p.direction === 'out' && p.suggestedCategory) {
    var c = categoryByName(ctx.categories, p.suggestedCategory);
    categoryId = c ? c.id : '';
  }
  var needsReview = !!p.needsReview;
  if (rule) needsReview = p.kind === 'atm' || p.maybeCash;
  // "Always treat X as cash": a rule pointing at Cash to sort turns a possible-cash payment into a withdrawal.
  if (rule && cashCat && rule.categoryId === cashCat.id && (p.maybeCash || p.kind === 'atm')) {
    p.kind = 'atm';
    p.maybeCash = false;
    needsReview = true;
  }
  if (p.kind === 'atm' && cashCat) categoryId = cashCat.id;
  if (p.direction === 'in') { categoryId = ''; needsReview = false; }

  var id = ctx.newId();
  var tx = {
    id: id, dedupeKey: p.dedupeKey, source: ctx.source, kind: p.kind, direction: p.direction,
    amount: p.amount, date: p.date || ctx.today, time: p.time || ctx.nowTime,
    merchant: p.merchant || '', counterparty: p.counterparty || '', counterpartyDisplay: p.counterpartyDisplay || '',
    categoryId: categoryId, note: '', cardLast4: p.cardLast4 || '', reference: p.reference || '',
    balanceAfter: p.balanceAfter, hiddenFee: fee, maybeCash: !!p.maybeCash, needsReview: needsReview,
    parentId: '', reactions: {}, comments: [], raw: p.raw
  };
  var feeRow = fee ? {
    id: ctx.newId(), dedupeKey: p.dedupeKey + ':fee', source: 'fee', kind: 'fee', direction: 'out', amount: fee,
    date: tx.date, time: tx.time, merchant: 'Bank fee', categoryId: feeCat ? feeCat.id : '',
    note: p.kind === 'atm' ? 'ATM fee' : 'Hidden fee', parentId: id, needsReview: false,
    maybeCash: false, reactions: {}, comments: [], raw: ''
  } : null;
  // Money received by InstaPay counts as income for the month.
  var income = p.kind === 'instapay_in' ? {
    month: tx.date.slice(0, 7), amount: p.amount, source: 'InstaPay', note: p.counterpartyDisplay || '', transactionId: id
  } : null;
  return { tx: tx, fee: feeRow, income: income };
}

/**
 * Applies her answer from the "To sort" inbox.
 *   as: 'cash' (it was an ATM withdrawal), 'keepCash' (withdrawal, split later),
 *       'categorize' (a purchase or a transfer: needs categoryId)
 */
function applyReview(tx, as, categoryId, cashCatId) {
  var out = Object.assign({}, tx);
  if (as === 'cash') {
    out.kind = 'atm'; out.maybeCash = false; out.categoryId = cashCatId || ''; out.needsReview = false;
  } else if (as === 'keepCash') {
    if (out.kind !== 'atm') throw apiErr('bad_input');
    out.needsReview = false;
  } else if (as === 'categorize') {
    if (!categoryId) throw apiErr('bad_input');
    out.categoryId = categoryId; out.maybeCash = false; out.needsReview = false;
  } else {
    throw apiErr('bad_input');
  }
  return out;
}

/** The rule "Always put X in Y" for a reviewed transaction, or null if it has no name to match. */
function ruleFor(tx, categoryId, user) {
  var field = ruleField(tx);
  if (!normKey(tx[field])) return null;
  return { field: field, pattern: tx[field], categoryId: categoryId, createdBy: user };
}

/** How much of one withdrawal is not split into expenses yet. */
function cashRemaining(parent, transactions) {
  var used = transactions.filter(function (t) { return !t.deleted && t.parentId === parent.id && t.kind === 'cash'; })
    .reduce(function (s, t) { return s + Number(t.amount || 0); }, 0);
  return Math.round((Number(parent.amount) - used) * 100) / 100;
}

/** Rows for "300 food, 200 transport" from one ATM withdrawal. */
function planSplit(parent, transactions, parts, today, nowTime) {
  if (!parent || parent.deleted || parent.kind !== 'atm') throw apiErr('bad_input');
  if (!parts || !parts.length || parts.length > 20) throw apiErr('bad_input');
  var total = 0;
  var rows = parts.map(function (p, i) {
    var amount = toMoney(p.amount, false);
    if (!p.categoryId) throw apiErr('bad_input');
    total += amount;
    return {
      dedupeKey: parent.dedupeKey + ':split:' + parent.id + ':' + today + nowTime + ':' + i,
      source: 'split', kind: 'cash', direction: 'out', amount: amount,
      date: /^\d{4}-\d{2}-\d{2}$/.test(p.date || '') ? p.date : today, time: nowTime,
      categoryId: String(p.categoryId), note: String(p.note || '').slice(0, 300), merchant: '',
      parentId: parent.id, needsReview: false, maybeCash: false, reactions: {}, comments: [], raw: ''
    };
  });
  if (Math.round(total * 100) > Math.round(cashRemaining(parent, transactions) * 100)) throw apiErr('too_much');
  return rows;
}

/**
 * "My real balance is…": records the check and, if it differs from the last SMS balance,
 * an "Untracked" row for the gap (which also becomes the new last known balance).
 */
function planBalanceCheck(actual, lastRow, today, nowTime) {
  var a = Math.round(Number(actual) * 100) / 100;
  if (!isFinite(a) || a < 0 || a > 100000000) throw apiErr('bad_input');
  var last = lastRow ? Number(lastRow.balanceAfter) : null;
  var diff = last === null ? 0 : Math.round((a - last) * 100) / 100;
  var check = { date: today, actualBalance: a, lastKnownBalance: last, difference: diff };
  var untracked = diff === 0 ? null : {
    source: 'balance', kind: 'untracked', direction: diff < 0 ? 'out' : 'in', amount: Math.abs(diff),
    date: today, time: nowTime, merchant: 'Untracked', categoryId: '', balanceAfter: a,
    dedupeKey: 'balance:' + today + nowTime, needsReview: false, maybeCash: false, reactions: {}, comments: [], raw: ''
  };
  // A first check with no SMS yet still sets the starting balance.
  if (last === null) untracked = {
    source: 'balance', kind: 'balance', direction: 'in', amount: 0, date: today, time: nowTime, merchant: 'Starting balance',
    categoryId: '', balanceAfter: a, dedupeKey: 'balance:' + today + nowTime, needsReview: false, maybeCash: false,
    reactions: {}, comments: [], raw: ''
  };
  return { check: check, untracked: untracked };
}

/** Shortcuts sends "Current Date" in the phone's own format; only trust it when it parses and is recent. */
function parseReceivedAt(value, nowMs) {
  var t = Date.parse(String(value || ''));
  if (!isFinite(t) || Math.abs(t - nowMs) > 3 * 86400000) return new Date(nowMs);
  return new Date(t);
}

// ---------- PIN attempts ----------
var MAX_PIN_TRIES = 5;
var LOCK_MINUTES = 15;

/**
 * state: { tries, lockedUntil } (ms) or null. Returns the new state after one wrong PIN.
 */
function recordWrongPin(state, nowMs) {
  var s = state && !(state.lockedUntil && state.lockedUntil <= nowMs) ? state : { tries: 0, lockedUntil: 0 };
  var tries = (s.tries || 0) + 1;
  return tries >= MAX_PIN_TRIES
    ? { tries: 0, lockedUntil: nowMs + LOCK_MINUTES * 60 * 1000 }
    : { tries: tries, lockedUntil: 0 };
}

function isLocked(state, nowMs) {
  return !!(state && state.lockedUntil && state.lockedUntil > nowMs);
}

function isValidPinFormat(pin) {
  return /^\d{4,6}$/.test(String(pin || ''));
}

/** Compares without stopping at the first difference. */
function safeEqual(a, b) {
  a = String(a); b = String(b);
  var diff = a.length ^ b.length;
  for (var i = 0; i < Math.max(a.length, b.length); i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

// ---------- rows ----------

/** Turns a 2D array from getValues() into objects keyed by the header row. */
function rowsToObjects(values) {
  if (!values || values.length < 2) return [];
  var header = values[0];
  var out = [];
  for (var r = 1; r < values.length; r++) {
    var o = {};
    for (var c = 0; c < header.length; c++) if (header[c]) o[header[c]] = values[r][c];
    out.push(o);
  }
  return out;
}

function isTrue(v) { return v === true || v === 'true' || v === 'TRUE'; }

function configFromRows(rows) {
  var cfg = {};
  rows.forEach(function (r) { if (r.key && !isTrue(r.deleted)) cfg[r.key] = r.value; });
  return cfg;
}

/** The start date as YYYY-MM-DD, whether the cell holds 2023-03-29, an ISO time, or 29/03/2023 (day first). */
function startDayOf(v) {
  v = String(v || '').trim();
  var iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (iso) return iso[0];
  var dmy = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(v);
  if (dmy && Number(dmy[2]) >= 1 && Number(dmy[2]) <= 12 && Number(dmy[1]) >= 1 && Number(dmy[1]) <= 31) {
    return dmy[3] + '-' + ('0' + dmy[2]).slice(-2) + '-' + ('0' + dmy[1]).slice(-2);
  }
  return '';
}

function publicNames(cfg) {
  return {
    herName: String(cfg.herName || 'Her'),
    herNickname: String(cfg.herNickname || cfg.herName || 'Her'),
    farisName: String(cfg.farisName || 'Faris')
  };
}

var DEFAULT_CONFIG = [
  ['herName', 'Menna'],
  ['herNickname', 'Manmony'],
  ['farisName', 'Faris'],
  ['startDate', ''],
  ['ntfyTopic', ''],
  ['photosFolderId', '']
];

// ---------- column types ----------
// Every cell is stored as plain text (so Sheets never turns dates into Date objects);
// these lists say how to turn the text back into the right JS type.
var BOOL_COLUMNS = ['deleted', 'pinned', 'repeatsYearly', 'system', 'archived', 'maybeCash',
  'needsReview', 'resolved', 'done'];
var NUMBER_COLUMNS = ['amount', 'limit', 'sortOrder', 'balanceAfter', 'hiddenFee', 'totalPages',
  'currentPage', 'rating', 'minutes', 'fromPage', 'toPage', 'page', 'tvmazeId', 'season', 'number',
  'actualBalance', 'lastKnownBalance', 'difference', 'count'];
var JSON_COLUMNS = ['reactions', 'replies', 'comments'];

function decodeRow(row) {
  var out = {};
  Object.keys(row).forEach(function (k) {
    var v = row[k];
    if (BOOL_COLUMNS.indexOf(k) >= 0) out[k] = isTrue(v);
    else if (NUMBER_COLUMNS.indexOf(k) >= 0) out[k] = v === '' || v === null || v === undefined ? null : Number(v);
    else if (JSON_COLUMNS.indexOf(k) >= 0) out[k] = parseJson(v, k === 'reactions' ? {} : []);
    else if (DATE_COLUMNS.indexOf(k) >= 0) out[k] = toDayText(v, k === 'month' ? 7 : 10);
    else out[k] = v === null || v === undefined ? '' : String(v);
  });
  return out;
}

// Google Sheets sometimes turns "2026-12-12" into a real date, which is read back as
// "2026-12-12T00:00:00+02:00". These columns only ever hold a day (or a month), so cut it back.
var DATE_COLUMNS = ['date', 'startedAt', 'finishedAt', 'due', 'memoryDate', 'airdate', 'unlockDate', 'month'];
function toDayText(v, len) {
  if (v === null || v === undefined) return '';
  var s = String(v);
  return /^\d{4}-\d{2}(-\d{2})?T/.test(s) ? s.slice(0, len) : s;
}

function encodeValue(k, v) {
  if (v === null || v === undefined) return '';
  if (JSON_COLUMNS.indexOf(k) >= 0) return JSON.stringify(v);
  if (BOOL_COLUMNS.indexOf(k) >= 0) return v ? 'true' : 'false';
  return String(v);
}

function parseJson(v, fallback) {
  if (v && typeof v === 'object') return v;
  try { return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
}

// ---------- sync ----------
// Tables the app syncs. Grows phase by phase.
var SYNC_TABLES = ['Notes', 'Moods', 'Arrows', 'Dates', 'Letters', 'Todos', 'Categories', 'Budgets', 'Income', 'Transactions',
  'Rules', 'BalanceChecks', 'Unparsed', 'Books', 'ReadingSessions', 'BookNotes', 'Shows', 'Episodes', 'Reflections'];

function changedSince(rows, since) {
  if (!since) return rows.filter(function (r) { return !r.deleted; });
  var t = Date.parse(since);
  // >= rather than >: sending a row twice is harmless, missing one is not.
  return rows.filter(function (r) { return (Date.parse(r.updatedAt) || 0) >= t; });
}

// ---------- notifications ----------
// They show on a locked screen, so they never carry what was written: only who and what kind.
function partnerOfUser(user) { return user === 'faris' ? 'her' : 'faris'; }

function senderName(user, names) {
  return user === 'faris' ? names.farisName : (names.herNickname || names.herName);
}

/** The love messages the heart menu can send: [title after the name, message]. */
var LOVE_KINDS = {
  heart: [' is thinking of you', 'Sending you love 💗'],
  hug: [' is sending you hugs', '🤗🤗🤗'],
  kiss: [' is sending you kisses', '😘😘😘'],
  hold: [' wants to hold you', '🫂💗'],
  kissYou: [' wants to kiss you', '💋'],
  miss: [' misses you', '🥺💗']
};
var LOVE_TEXT_MAX = 120;

/** A typed love message made safe for one notification line: single spaces, at most 120 characters. */
function cleanLoveText(text) {
  var t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
  if (!t) throw apiErr('bad_input');
  return Array.from(t).slice(0, LOVE_TEXT_MAX).join('');
}

/** Her weekend reading reminders, by day of the week (0 = Sunday). The streak counts the same days (frontend/src/streaks.ts). */
var READING_REMINDERS = {
  4: [', the weekend is here 📖', 'Your book missed you. A few pages tonight? 💗'],
  5: [', cosy Friday reading? ☕', 'One chapter keeps your streak going 🔥'],
  6: [', last weekend night 🌙', 'Curl up with your book before the week starts 📚']
};

/** The day of the week to remind her for, or null: not her weekend, or she has read today already. */
function readingReminderDay(today, sessions) {
  var weekday = new Date(today + 'T12:00:00Z').getUTCDay();
  var hasRead = sessions.some(function (s) { return !s.deleted && s.date === today; });
  return READING_REMINDERS[weekday] && !hasRead ? weekday : null;
}

/** Title and message for one event. text is for kind 'custom', and the weekday for kind 'reading'. */
function buildNotification(kind, from, names, text) {
  var n = senderName(from, names);
  if (LOVE_KINDS[kind]) return { title: n + LOVE_KINDS[kind][0], message: LOVE_KINDS[kind][1] };
  if (kind === 'custom') return { title: n + ' 💌', message: cleanLoveText(text) };
  if (kind === 'arrow') { // text: { added, today }
    return {
      title: n + ' shot ' + (text.added > 1 ? text.added + ' arrows' : 'an arrow') + ' at your heart 💘',
      message: text.today > 1 ? 'That makes ' + text.today + ' today 🏹' : 'The first one today 🏹'
    };
  }
  if (kind === 'reading') return { title: n + READING_REMINDERS[text][0], message: READING_REMINDERS[text][1] };
  var all = {
    note: { title: 'A new note from ' + n, message: 'Open Cupid to read it 💌' },
    memory: { title: 'A new photo note from ' + n, message: 'Open Cupid to see it 📸' },
    letter: { title: n + ' wrote you a letter', message: 'Open Cupid to see when you can open it ✉️' },
    letterOpened: { title: n + ' opened your letter', message: 'Your letter was read 💗' },
    test: { title: 'Notifications work 🎉', message: 'This phone will now get Cupid notifications.' }
  };
  if (!all[kind]) throw apiErr('bad_input');
  return all[kind];
}

// ---------- open-when letters ----------
/**
 * What a person may see of a letter. The writer sees everything. The reader gets the body
 * only once the letter has been opened (openLetter), so a sealed letter's text never
 * reaches the reader's phone early.
 */
function letterForUser(letter, user) {
  if (letter.author === user || letter.openedAt) return letter;
  return Object.assign({}, letter, { body: '' });
}

/** The letter row after the reader opens it. Throws 'locked' before its unlock date. */
function planOpenLetter(letter, user, today, nowIso) {
  if (!letter || letter.deleted) throw apiErr('not_found');
  if (letter.author === user) throw apiErr('forbidden');
  if (letter.openedAt) return letter;
  if (letter.unlockType === 'date' && !(isDate(letter.unlockDate) && today >= letter.unlockDate)) throw apiErr('locked');
  return Object.assign({}, letter, { openedAt: nowIso });
}

// ---------- writes ----------
// Fields a client may set per table. id/createdAt/updatedAt/deleted and the
// owner field are always set by the server.
var WRITABLE = {
  Notes: ['type', 'text', 'sticker', 'photoId', 'memoryDate', 'pinned'],
  Moods: ['date', 'mood', 'note'],
  Arrows: ['date', 'count'],
  Dates: ['title', 'date', 'emoji', 'repeatsYearly', 'kind'],
  // openedAt is set only by openLetter.
  Letters: ['title', 'unlockType', 'unlockDate', 'body'],
  Todos: ['text', 'list', 'due', 'priority', 'done', 'doneAt'],
  Categories: ['name', 'emoji', 'color', 'sortOrder', 'archived'],
  Budgets: ['month', 'categoryId', 'limit'],
  Income: ['month', 'amount', 'source', 'note'],
  // source/kind/direction are set by the server for manual entries (bank SMS comes in phase 4)
  Transactions: ['amount', 'date', 'time', 'merchant', 'categoryId', 'note'],
  Books: ['title', 'author', 'coverUrl', 'totalPages', 'currentPage', 'shelf', 'startedAt', 'finishedAt', 'rating', 'reflection'],
  ReadingSessions: ['bookId', 'date', 'minutes', 'fromPage', 'toPage', 'note'],
  BookNotes: ['bookId', 'page', 'kind', 'text'],
  // tvmazeId is set only by importShow; a show added by hand has none.
  Shows: ['title', 'posterUrl', 'status', 'rating', 'kind'],
  // Episodes come from importShow; the app only ticks them.
  Episodes: ['watchedAt'],
  Reflections: ['showId', 'scope', 'season', 'number', 'text', 'rating', 'emoji']
};
var SHELVES = ['reading', 'want', 'finished'];
var PARENT_OF = {
  ReadingSessions: { table: 'Books', field: 'bookId' },
  BookNotes: { table: 'Books', field: 'bookId' },
  Reflections: { table: 'Shows', field: 'showId' }
};
var DATE_KINDS = ['anniversary', 'countdown', 'birthday'];
var UNLOCK_TYPES = ['date', 'anytime'];
var SHOW_STATUSES = ['watching', 'paused', 'finished', 'dropped'];
var MOVIE_STATUSES = ['want', 'finished'];
var REFLECTION_SCOPES = ['episode', 'season', 'show'];
var OWNER_FIELD = { Notes: 'author', Moods: 'user', Arrows: 'user', Letters: 'author' };
var MOODS = ['happy', 'loved', 'excited', 'tired', 'stressed', 'sad', 'sick'];
var REACTIONS = ['❤️', '🥹', '😂', '🥰'];

function apiErr(code) { var e = new Error(code); e.code = code; return e; }

/**
 * Tables where a second save for the same thing must update the first row, not add one:
 * one mood and one arrow count per person per day, one limit per category per month.
 */
function findNaturalMatch(table, rows, user, input) {
  var live = rows.filter(function (r) { return !r.deleted; });
  if (table === 'Moods' || table === 'Arrows') return live.filter(function (r) { return r.user === user && r.date === input.date; })[0] || null;
  if (table === 'Budgets') return live.filter(function (r) { return r.month === input.month && r.categoryId === input.categoryId; })[0] || null;
  return null;
}

function isValidId(id) { return /^[A-Za-z0-9_-]{8,32}$/.test(String(id || '')); }

/**
 * Works out the row to save for an upsert.
 * existing: the current row (decoded) or null. input: what the client sent.
 * Returns the full row without timestamps (the caller adds those).
 */
function buildUpsert(user, table, existing, input) {
  if (!canWrite(user, table, 'write') || !WRITABLE[table]) throw apiErr('forbidden');
  input = input || {};
  var owner = OWNER_FIELD[table];
  var row = existing ? Object.assign({}, existing) : { id: isValidId(input.id) ? input.id : null };
  if (existing && existing.deleted) throw apiErr('not_found');
  var fields = WRITABLE[table];
  if (existing && owner && existing[owner] !== user) {
    // Partner's note: only pinning is allowed.
    fields = table === 'Notes' ? ['pinned'] : [];
    if (!fields.length) throw apiErr('forbidden');
  }
  if (table === 'Categories' && existing && existing.system) {
    // Cash to sort and Bank fees are needed by the bank-SMS pipeline: no renaming or archiving.
    fields = ['emoji', 'color', 'sortOrder'];
  }
  if (table === 'Transactions' && existing && existing.source !== 'manual') {
    // From the bank (or a split/fee/balance check): the amount and date are facts, only the category and note change.
    fields = ['categoryId', 'note'];
  }
  fields.forEach(function (f) { if (f in input) row[f] = input[f]; });
  if (table === 'Transactions' && existing && existing.needsReview && row.categoryId && existing.kind !== 'atm') {
    row.needsReview = false;
    row.maybeCash = false;
  }
  if (!existing && owner) row[owner] = user;
  if (table === 'Transactions' && !existing) {
    row.source = 'manual';
    // 'cash' = paid from her cash wallet (lowers "Cash in wallet"); otherwise a plain manual entry
    row.kind = input.kind === 'cash' ? 'cash' : 'manual';
    row.direction = 'out';
  }
  if (table === 'Categories' && !existing) row.system = false;
  if (table === 'Episodes' && !existing) throw apiErr('bad_input');
  // A letter that has been opened was read as it was: no more edits.
  if (table === 'Letters' && existing && existing.openedAt) throw apiErr('forbidden');
  if (table === 'Letters' && !existing) row.openedAt = '';
  validateRow(table, row);
  // A phone that hasn't caught up yet never lowers the day's count.
  if (table === 'Arrows' && existing) row.count = Math.max(row.count, existing.count);
  return row;
}

function isDate(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')); }
/** Whole number in [min, max], or null when empty. */
function toInt(v, min, max) {
  if (v === '' || v === null || v === undefined) return null;
  var n = Number(v);
  if (!isFinite(n) || Math.floor(n) !== n || n < min || n > max) throw apiErr('bad_input');
  return n;
}
function toRating(v) { return toInt(v, 1, 5); }
function httpsUrl(v) {
  v = String(v || '');
  if (!v) return '';
  if (!/^https:\/\/[^\s"'<>]+$/.test(v) || v.length > 500) throw apiErr('bad_input');
  return v;
}

function validateReadWatch(table, row) {
  if (table === 'Books') {
    row.title = String(row.title || '').trim().slice(0, 200);
    if (!row.title) throw apiErr('bad_input');
    row.author = String(row.author || '').trim().slice(0, 200);
    row.coverUrl = httpsUrl(row.coverUrl);
    row.totalPages = toInt(row.totalPages, 1, 20000);
    row.currentPage = toInt(row.currentPage, 0, 20000) || 0;
    if (row.totalPages && row.currentPage > row.totalPages) row.currentPage = row.totalPages;
    if (SHELVES.indexOf(row.shelf) < 0) throw apiErr('bad_input');
    if (row.startedAt && !isDate(row.startedAt)) throw apiErr('bad_input');
    if (row.finishedAt && !isDate(row.finishedAt)) throw apiErr('bad_input');
    row.rating = toRating(row.rating);
    row.reflection = String(row.reflection || '').slice(0, 5000);
  } else if (table === 'ReadingSessions') {
    if (!row.bookId || !isDate(row.date)) throw apiErr('bad_input');
    row.minutes = toInt(row.minutes, 0, 24 * 60) || 0;
    row.fromPage = toInt(row.fromPage, 0, 20000);
    row.toPage = toInt(row.toPage, 0, 20000);
    if (row.fromPage !== null && row.toPage !== null && row.toPage < row.fromPage) throw apiErr('bad_input');
    if (!row.minutes && row.toPage === null) throw apiErr('bad_input');
    row.note = String(row.note || '').slice(0, 1000);
  } else if (table === 'BookNotes') {
    if (!row.bookId || (row.kind !== 'quote' && row.kind !== 'note')) throw apiErr('bad_input');
    row.page = toInt(row.page, 0, 20000);
    row.text = String(row.text || '').trim().slice(0, 3000);
    if (!row.text) throw apiErr('bad_input');
  } else if (table === 'Shows') {
    row.title = String(row.title || '').trim().slice(0, 200);
    if (!row.title) throw apiErr('bad_input');
    row.posterUrl = httpsUrl(row.posterUrl);
    row.kind = row.kind === 'movie' ? 'movie' : ''; // empty = a series
    if ((row.kind ? MOVIE_STATUSES : SHOW_STATUSES).indexOf(row.status) < 0) throw apiErr('bad_input');
    row.rating = toRating(row.rating);
  } else if (table === 'Episodes') {
    if (row.watchedAt && !/^\d{4}-\d{2}-\d{2}T/.test(String(row.watchedAt))) throw apiErr('bad_input');
    row.watchedAt = row.watchedAt || '';
  } else if (table === 'Reflections') {
    if (!row.showId || REFLECTION_SCOPES.indexOf(row.scope) < 0) throw apiErr('bad_input');
    row.season = row.scope === 'show' ? null : toInt(row.season, 0, 1000);
    row.number = row.scope === 'episode' ? toInt(row.number, 0, 100000) : null;
    if (row.scope !== 'show' && row.season === null) throw apiErr('bad_input');
    if (row.scope === 'episode' && row.number === null) throw apiErr('bad_input');
    row.text = String(row.text || '').trim().slice(0, 5000);
    row.rating = toRating(row.rating);
    row.emoji = String(row.emoji || '').slice(0, 8);
    if (!row.text && !row.rating && !row.emoji) throw apiErr('bad_input');
  }
}

// ---------- Open Library, TVmaze and Wikipedia ----------

/** Open Library search.json -> a short list of books. */
function parseOpenLibrary(json) {
  return ((json && json.docs) || []).slice(0, 12).map(function (d) {
    return {
      key: String(d.key || ''),
      title: String(d.title || '').slice(0, 200),
      author: (d.author_name || []).slice(0, 2).join(', ').slice(0, 200),
      coverUrl: d.cover_i ? 'https://covers.openlibrary.org/b/id/' + d.cover_i + '-M.jpg' : '',
      totalPages: d.number_of_pages_median ? Math.round(d.number_of_pages_median) : null,
      year: d.first_publish_year || null
    };
  }).filter(function (b) { return b.title; });
}

function httpsImage(url) { return url ? String(url).replace(/^http:/, 'https:') : ''; }

/** TVmaze /search/shows -> a short list of shows. */
function parseTvmazeSearch(json) {
  return (json || []).slice(0, 12).map(function (r) {
    var s = r.show || {};
    return {
      tvmazeId: s.id,
      title: String(s.name || '').slice(0, 200),
      posterUrl: httpsImage(s.image && (s.image.medium || s.image.original)),
      year: s.premiered ? Number(String(s.premiered).slice(0, 4)) : null,
      network: (s.network && s.network.name) || (s.webChannel && s.webChannel.name) || ''
    };
  }).filter(function (s) { return s.tvmazeId && s.title; });
}

/** Wikipedia film search -> a short list of movies, best match first. */
function parseWikipediaFilms(json) {
  var pages = (json && json.query && json.query.pages) || {};
  return Object.keys(pages).map(function (k) { return pages[k]; })
    .filter(function (p) { return p.title && !/^List of /.test(p.title); })
    .sort(function (a, b) { return a.index - b.index; })
    .map(function (p) {
      var poster = String((p.thumbnail && p.thumbnail.source) || '').split('?')[0];
      return {
        title: p.title.replace(/ \([^)]*film\)$/, '').slice(0, 200), // "Wicked (2024 film)" -> "Wicked"
        posterUrl: poster.length <= 500 ? poster : '', // longer ones are refused when saving
        about: String(p.description || '').slice(0, 200)
      };
    });
}

/**
 * TVmaze /shows/:id?embed=episodes -> what to save.
 * existingShow: a live show already imported with the same tvmazeId (re-import adds only new episodes).
 */
function planShowImport(json, existingShow, existingEpisodes, newId) {
  if (!json || !json.id || !json.name) throw apiErr('lookup_failed');
  var show = existingShow ? null : {
    id: newId(), tvmazeId: json.id, title: String(json.name).slice(0, 200),
    posterUrl: httpsImage(json.image && (json.image.medium || json.image.original)),
    status: 'watching', rating: null, reactions: {}, comments: []
  };
  var showId = existingShow ? existingShow.id : show.id;
  var have = {};
  (existingEpisodes || []).forEach(function (e) { if (e.showId === showId && !e.deleted) have[e.season + ':' + e.number] = true; });
  var eps = ((json._embedded && json._embedded.episodes) || []).filter(function (e) {
    // Specials have no number; they are left out.
    return e.season !== null && e.number !== null && e.season !== undefined && e.number !== undefined && !have[e.season + ':' + e.number];
  }).map(function (e) {
    return {
      id: newId(), showId: showId, season: Number(e.season), number: Number(e.number),
      title: String(e.name || '').slice(0, 200), airdate: isDate(e.airdate) ? e.airdate : '', watchedAt: ''
    };
  });
  return { show: show, showId: showId, episodes: eps };
}

function validateRow(table, row) {
  validateReadWatch(table, row);
  if (table === 'Notes') {
    if (row.type !== 'note' && row.type !== 'memory') throw apiErr('bad_input');
    row.text = String(row.text || '').slice(0, 2000);
    row.sticker = String(row.sticker || '').slice(0, 8);
    if (row.type === 'note' && !row.text.trim()) throw apiErr('bad_input');
    if (row.type === 'memory' && !row.photoId) throw apiErr('bad_input');
    if (row.memoryDate && !/^\d{4}-\d{2}-\d{2}$/.test(row.memoryDate)) throw apiErr('bad_input');
    row.pinned = !!row.pinned;
  }
  if (table === 'Moods') {
    if (MOODS.indexOf(row.mood) < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(row.date || '')) throw apiErr('bad_input');
    row.note = String(row.note || '').slice(0, 300);
  }
  if (table === 'Arrows') {
    row.count = Number(row.count);
    if (!isDate(row.date) || !(row.count >= 1 && row.count <= 9999 && row.count % 1 === 0)) throw apiErr('bad_input');
  }
  if (table === 'Todos') {
    row.text = String(row.text || '').trim().slice(0, 500);
    if (!row.text) throw apiErr('bad_input');
    row.list = String(row.list || '').trim().slice(0, 40);
    row.due = row.due || '';
    if (row.due && !/^\d{4}-\d{2}-\d{2}$/.test(row.due)) throw apiErr('bad_input');
    row.priority = row.priority || 'normal';
    if (['low', 'normal', 'high'].indexOf(row.priority) < 0) throw apiErr('bad_input');
    row.done = !!row.done;
    row.doneAt = row.done ? String(row.doneAt || '').slice(0, 30) : '';
  }
  if (table === 'Categories') {
    row.name = String(row.name || '').trim().slice(0, 40);
    if (!row.name) throw apiErr('bad_input');
    row.emoji = String(row.emoji || '').slice(0, 8);
    row.color = /^#[0-9a-fA-F]{6}$/.test(row.color || '') ? row.color : '#e2e2e2';
    row.sortOrder = Number(row.sortOrder) || 0;
    row.archived = !!row.archived;
  }
  if (table === 'Budgets') {
    if (!/^\d{4}-\d{2}$/.test(row.month || '') || !row.categoryId) throw apiErr('bad_input');
    row.limit = toMoney(row.limit, true);
  }
  if (table === 'Income') {
    if (!/^\d{4}-\d{2}$/.test(row.month || '')) throw apiErr('bad_input');
    row.amount = toMoney(row.amount, false);
    row.source = String(row.source || 'manual').slice(0, 30);
    row.note = String(row.note || '').slice(0, 300);
  }
  if (table === 'Transactions') {
    row.amount = toMoney(row.amount, false);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date || '')) throw apiErr('bad_input');
    if (row.time && !/^\d{2}:\d{2}$/.test(row.time)) throw apiErr('bad_input');
    row.merchant = String(row.merchant || '').slice(0, 80);
    row.note = String(row.note || '').slice(0, 300);
    row.categoryId = String(row.categoryId || '');
  }
  if (table === 'Dates') {
    row.title = String(row.title || '').trim().slice(0, 80);
    if (!row.title || !isDate(row.date)) throw apiErr('bad_input');
    row.emoji = String(row.emoji || '').slice(0, 8);
    row.repeatsYearly = row.repeatsYearly === true || row.repeatsYearly === 'true';
    if (DATE_KINDS.indexOf(row.kind) < 0) row.kind = 'countdown';
  }
  if (table === 'Letters') {
    row.title = String(row.title || '').trim().slice(0, 120);
    row.body = String(row.body || '').slice(0, 20000);
    if (!row.title || !row.body.trim() || UNLOCK_TYPES.indexOf(row.unlockType) < 0) throw apiErr('bad_input');
    if (row.unlockType === 'date' && !isDate(row.unlockDate)) throw apiErr('bad_input');
    if (row.unlockType === 'anytime') row.unlockDate = '';
  }
}

/** EGP amount: a number with at most 2 decimals, positive (or zero when allowed). */
function toMoney(v, allowZero) {
  var n = Math.round(Number(v) * 100) / 100;
  if (!isFinite(n) || n < 0 || (!allowZero && n === 0) || n > 100000000) throw apiErr('bad_input');
  return n;
}

/** Only the owner can delete; shared tables without owner: anyone who can write. */
function canRemove(user, table, existing) {
  if (!canWrite(user, table, 'write')) return false;
  if (table === 'Categories') return false; // archive instead, so old transactions keep their category
  if (table === 'Episodes') return false; // untick instead; they belong to an imported show
  var owner = OWNER_FIELD[table];
  return !owner || existing[owner] === user;
}

/** One reaction per person; tapping the same emoji again removes it. */
function toggleReaction(reactions, user, emoji) {
  if (REACTIONS.indexOf(emoji) < 0) throw apiErr('bad_input');
  var out = Object.assign({}, reactions || {});
  if (out[user] === emoji) delete out[user];
  else out[user] = emoji;
  return out;
}

function addComment(list, user, text, id, at) {
  text = String(text || '').trim().slice(0, 1000);
  if (!text) throw apiErr('bad_input');
  return (list || []).concat([{ id: id, user: user, text: text, at: at }]);
}

/** Notes keep their thread in "replies"; everything else in "comments". */
function commentField(table) { return table === 'Notes' ? 'replies' : 'comments'; }

if (typeof module !== 'undefined') {
  module.exports = {
    TABLES: TABLES, tableColumns: tableColumns, canRead: canRead, canWrite: canWrite,
    recordWrongPin: recordWrongPin, isLocked: isLocked, isValidPinFormat: isValidPinFormat,
    safeEqual: safeEqual, rowsToObjects: rowsToObjects, configFromRows: configFromRows,
    publicNames: publicNames, DEFAULT_CONFIG: DEFAULT_CONFIG, MAX_PIN_TRIES: MAX_PIN_TRIES,
    decodeRow: decodeRow, isTrue: isTrue, encodeValue: encodeValue, changedSince: changedSince,
    buildUpsert: buildUpsert, canRemove: canRemove, toggleReaction: toggleReaction,
    addComment: addComment, commentField: commentField, SYNC_TABLES: SYNC_TABLES, WRITABLE: WRITABLE,
    findNaturalMatch: findNaturalMatch, defaultCategoryRows: defaultCategoryRows, budgetsToCopy: budgetsToCopy,
    planSmsIngest: planSmsIngest, applyReview: applyReview, ruleFor: ruleFor, findRule: findRule,
    planSplit: planSplit, cashRemaining: cashRemaining, planBalanceCheck: planBalanceCheck,
    lastBalanceRow: lastBalanceRow, parseReceivedAt: parseReceivedAt, normKey: normKey,
    PARENT_OF: PARENT_OF, startDayOf: startDayOf, buildNotification: buildNotification, readingReminderDay: readingReminderDay, LOVE_KINDS: LOVE_KINDS, cleanLoveText: cleanLoveText, partnerOfUser: partnerOfUser, letterForUser: letterForUser, planOpenLetter: planOpenLetter, parseOpenLibrary: parseOpenLibrary, parseTvmazeSearch: parseTvmazeSearch, parseWikipediaFilms: parseWikipediaFilms, planShowImport: planShowImport
  };
}
