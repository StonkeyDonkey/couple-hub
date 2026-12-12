/**
 * Our Hub — Apps Script web app. One doPost router (SPEC §7).
 * Pure logic lives in core.js; this file talks to Sheets, Drive and Script Properties.
 *
 * First time: run setup() once from the Apps Script editor (see docs/SETUP.md).
 */

var TZ = 'Africa/Cairo';

function doGet() {
  return json_({ ok: true, data: 'Our Hub API is running' });
}

function doPost(e) {
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    return json_({ ok: true, data: route_(req) });
  } catch (err) {
    var code = err && err.code ? err.code : 'server_error';
    if (!err || !err.code) console.error(err && err.stack ? err.stack : err);
    return json_({ ok: false, error: code });
  }
}

function route_(req) {
  switch (req.action) {
    case 'names': return publicNames(getConfig_());
    case 'login': return login_(req);
    case 'me': {
      var user = auth_(req);
      return { user: user, names: publicNames(getConfig_()) };
    }
    case 'logout': return logout_(req);
    default: throw apiError_('unknown_action');
  }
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
    if (values[r][hCol] === hash && !values[r][dCol]) {
      // Update "last seen" at most once an hour to keep requests fast.
      var last = Date.parse(values[r][seenCol]) || 0;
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
        sheet.getRange(r + 1, header.indexOf('deleted') + 1).setValue(true);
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
  if (!s) throw apiError_('missing_tab_' + name);
  return s;
}

function readTable_(name) {
  return rowsToObjects(sheet_(name).getDataRange().getValues());
}

function getConfig_() {
  return configFromRows(readTable_('Config'));
}

function appendRow_(table, obj) {
  var sheet = sheet_(table);
  var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var now = nowIso_();
  var row = Object.assign({ id: newId_(), createdAt: now, updatedAt: now, deleted: false }, obj);
  sheet.appendRow(header.map(function (h) { return row[h] === undefined ? '' : row[h]; }));
  return row;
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
