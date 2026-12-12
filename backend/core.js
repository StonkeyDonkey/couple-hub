/**
 * Plain business logic for the Apps Script back end.
 * No Apps Script services are used here, so this file also runs in Node for tests.
 */

var COMMON_COLUMNS = ['id', 'createdAt', 'updatedAt', 'deleted'];

// One Sheet tab per table (SPEC §6). Common columns are added in front.
var TABLES = {
  Config: ['key', 'value'],
  Sessions: ['tokenHash', 'user', 'deviceLabel', 'lastSeenAt'],
  Notes: ['author', 'type', 'text', 'photoId', 'memoryDate', 'pinned', 'reactions', 'replies'],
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

function configFromRows(rows) {
  var cfg = {};
  rows.forEach(function (r) { if (r.key && !r.deleted) cfg[r.key] = r.value; });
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

if (typeof module !== 'undefined') {
  module.exports = {
    TABLES: TABLES, tableColumns: tableColumns, canRead: canRead, canWrite: canWrite,
    recordWrongPin: recordWrongPin, isLocked: isLocked, isValidPinFormat: isValidPinFormat,
    safeEqual: safeEqual, rowsToObjects: rowsToObjects, configFromRows: configFromRows,
    publicNames: publicNames, DEFAULT_CONFIG: DEFAULT_CONFIG, MAX_PIN_TRIES: MAX_PIN_TRIES
  };
}
