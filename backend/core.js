/**
 * Plain business logic for the Apps Script back end.
 * No Apps Script services are used here, so this file also runs in Node for tests.
 */

var COMMON_COLUMNS = ['id', 'createdAt', 'updatedAt', 'deleted'];

// One Sheet tab per table (SPEC §6). Common columns are added in front.
var TABLES = {
  Config: ['key', 'value'],
  Sessions: ['tokenHash', 'user', 'deviceLabel', 'lastSeenAt'],
  Notes: ['author', 'type', 'text', 'sticker', 'photoId', 'memoryDate', 'pinned', 'reactions', 'replies'],
  Dates: ['title', 'date', 'emoji', 'repeatsYearly', 'kind'],
  Letters: ['author', 'title', 'unlockType', 'unlockDate', 'body', 'openedAt'],
  Moods: ['user', 'date', 'mood', 'note'],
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
  Shows: ['tvmazeId', 'title', 'posterUrl', 'status', 'rating'],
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
var SHARED_TABLES = ['Notes', 'Dates', 'Letters', 'Moods'];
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
  'actualBalance', 'lastKnownBalance', 'difference'];
var JSON_COLUMNS = ['reactions', 'replies', 'comments'];

function decodeRow(row) {
  var out = {};
  Object.keys(row).forEach(function (k) {
    var v = row[k];
    if (BOOL_COLUMNS.indexOf(k) >= 0) out[k] = isTrue(v);
    else if (NUMBER_COLUMNS.indexOf(k) >= 0) out[k] = v === '' || v === null || v === undefined ? null : Number(v);
    else if (JSON_COLUMNS.indexOf(k) >= 0) out[k] = parseJson(v, k === 'reactions' ? {} : []);
    else out[k] = v === null || v === undefined ? '' : String(v);
  });
  return out;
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
var SYNC_TABLES = ['Notes', 'Moods', 'Dates', 'Todos'];

function changedSince(rows, since) {
  if (!since) return rows.filter(function (r) { return !r.deleted; });
  var t = Date.parse(since);
  // >= rather than >: sending a row twice is harmless, missing one is not.
  return rows.filter(function (r) { return (Date.parse(r.updatedAt) || 0) >= t; });
}

// ---------- writes ----------
// Fields a client may set per table. id/createdAt/updatedAt/deleted and the
// owner field are always set by the server.
var WRITABLE = {
  Notes: ['type', 'text', 'sticker', 'photoId', 'memoryDate', 'pinned'],
  Moods: ['date', 'mood', 'note'],
  Dates: ['title', 'date', 'emoji', 'repeatsYearly', 'kind'],
  Todos: ['text', 'list', 'due', 'priority', 'done', 'doneAt']
};
var OWNER_FIELD = { Notes: 'author', Moods: 'user', Letters: 'author' };
var MOODS = ['happy', 'loved', 'excited', 'tired', 'stressed', 'sad', 'sick'];
var REACTIONS = ['❤️', '🥹', '😂', '🥰'];

function apiErr(code) { var e = new Error(code); e.code = code; return e; }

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
  fields.forEach(function (f) { if (f in input) row[f] = input[f]; });
  if (!existing && owner) row[owner] = user;
  validateRow(table, row);
  return row;
}

function validateRow(table, row) {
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
  if (table === 'Dates') {
    if (!String(row.title || '').trim() || !/^\d{4}-\d{2}-\d{2}$/.test(row.date || '')) throw apiErr('bad_input');
  }
}

/** Only the owner can delete; shared tables without owner: anyone who can write. */
function canRemove(user, table, existing) {
  if (!canWrite(user, table, 'write')) return false;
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
    addComment: addComment, commentField: commentField, SYNC_TABLES: SYNC_TABLES
  };
}
