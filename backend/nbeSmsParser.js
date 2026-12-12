/**
 * NBE (BanK-AlAhly) SMS parser for the couple hub app.
 *
 * Turns one Arabic bank SMS into a transaction object.
 * Runs unchanged in Google Apps Script (V8 runtime) and in Node (for tests).
 *
 * Usage:
 *   const tx = parseNbeSms(smsText, new Date());   // receivedAt is used to infer the year
 *   if (tx.ok) { ...append a row to the Transactions sheet... }
 *   else       { ...append the raw text to the Unparsed sheet... }
 *
 * Known message types (from real samples, Oct 2026):
 *   instapay_in   تم إضافة تحويل لحظي لبطاقتكم ... بمبلغ X جم من NAME رقم مرجعي REF يوم DD-MM الساعة HH:MM
 *   instapay_out  تم تنفيذ تحويل لحظي من بطاقتكم ... بمبلغ X جم إلى NAME رقم مرجعي REF يوم DD-MM الساعة HH:MM
 *   card_purchase تم خصم EGP X من بطاقة ... رقم 1234 باستخدام METHOD عند MERCHANT يوم DD/MM/YY الساعه HH:MM المتاح Y EGP
 *   instapay_bill تم خصم مبلغ X جم لحظيا باستخدام شبكة المدفوعات اللحظية ... عند MERCHANT يوم DD-MM الساعة HH:MM مرجع التاجر REF
 *   ATM, other bank's machine: worded exactly like a card purchase, often with no spaces:
 *                 تم خصم EGP 1000 من بطاقة الدفع المقدم رقم6429 عندCAIRO MARRIOTT HOTEL E CA يوم28/09/26 الساعة10:22 المتاح1200.93EGP
 *                 -> card_purchase with maybeCash=true; detectHiddenFee() turns it into 'atm'
 *                    when the balance shows the ATM fee
 *   atm           wording with سحب / ATM / ماكينة (no real sample yet; NBE's own machines may use it)
 */

// ---------- text helpers ----------

function normalizeSms(text) {
  return String(text || '')
    // Arabic-Indic and Persian digits -> ASCII
    .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
    .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
    // Arabic decimal/thousands separators
    .replace(/٫/g, '.').replace(/٬/g, ',')
    // invisible bidi control marks that iOS sometimes keeps when copying
    .replace(/[‎‏‪-‮⁦-⁩؜]/g, '')
    // tatweel
    .replace(/ـ/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function toNumber(s) {
  if (s == null) return null;
  var n = parseFloat(String(s).replace(/,/g, ''));
  return isNaN(n) ? null : n;
}

function firstMatch(text, regexes) {
  for (var i = 0; i < regexes.length; i++) {
    var m = text.match(regexes[i]);
    if (m) {
      for (var g = 1; g < m.length; g++) if (m[g] != null) return m[g].trim();
    }
  }
  return null;
}

function pad2(n) { return (n < 10 ? '0' : '') + n; }

// Masked names like "احمد ا******* م****" -> "احمد ا. م."
function displayName(masked) {
  if (!masked) return null;
  var words = masked.split(' ').filter(function (w) { return w.replace(/\*/g, '').length > 0; });
  return words.map(function (w, i) {
    var clean = w.replace(/\*+/g, '');
    return (i > 0 && w.indexOf('*') !== -1) ? clean.charAt(0) + '.' : clean;
  }).join(' ');
}

// ---------- date ----------

// SMS dates come as DD-MM or DD/MM/YY. The year is inferred from when the SMS arrived.
function parseDate(text, receivedAt) {
  var m = text.match(/يوم\s*(\d{1,2})[-\/](\d{1,2})(?:[-\/](\d{2,4}))?/);
  var t = text.match(/الساع[ةه]\s*(\d{1,2}):(\d{2})/);
  var ref = receivedAt instanceof Date ? receivedAt : new Date();
  if (!m) return { date: null, time: t ? pad2(+t[1]) + ':' + t[2] : null };

  var day = +m[1], month = +m[2], year;
  if (m[3]) {
    year = +m[3];
    if (year < 100) year += 2000;
  } else {
    year = ref.getFullYear();
    // a December SMS processed in January belongs to last year
    if (month > ref.getMonth() + 1) year -= 1;
  }
  return {
    date: year + '-' + pad2(month) + '-' + pad2(day),
    time: t ? pad2(+t[1]) + ':' + t[2] : null
  };
}

// ---------- category suggestions ----------
// Defaults only. Her own merchant -> category choices should live in a "Rules" sheet
// and be checked before these.
var DEFAULT_RULES = [
  { re: /PHAR|صيدل/i,                                     category: 'Health' },
  { re: /RECHARGE|VODAFONE|ORANGE|ETISALAT|E&|\bWE\b|TE DATA/i, category: 'Phone & Internet' },
  { re: /TALABAT|ELMENUS|MCDONALD|KFC|STARBUCKS|COFFEE|CAFE|BAKERY/i, category: 'Food & Drinks' },
  { re: /UBER|CAREEM|INDRIVE|DIDI|SWVL|METRO|FUEL|PETROL|WATANIYA|CHILLOUT/i, category: 'Transport' },
  { re: /CARREFOUR|SPINNEYS|METRO MARKET|KAZYON|HYPER|MARKET|GOURMET/i, category: 'Groceries' },
  { re: /AMAZON|NOON|JUMIA|SHEIN|ZARA|H&M|DEFACTO|LC WAIKIKI/i, category: 'Shopping' },
  { re: /NETFLIX|SPOTIFY|APPLE\.COM|ANGHAMI|SHAHID|YOUTUBE|WATCH IT/i, category: 'Subscriptions' }
];

function suggestCategory(tx) {
  if (tx.kind === 'instapay_in') return 'Income';
  if (tx.kind === 'atm') return 'Cash to sort';
  var hay = (tx.merchant || '') + ' ' + (tx.counterparty || '');
  for (var i = 0; i < DEFAULT_RULES.length; i++) {
    if (DEFAULT_RULES[i].re.test(hay)) return DEFAULT_RULES[i].category;
  }
  return null;
}

// ---------- main ----------

var AMOUNT = '([\\d,]+(?:\\.\\d+)?)';
var CUR = '(?:جم|جنيه|EGP|ج\\.م)';

function parseNbeSms(rawText, receivedAt) {
  var text = normalizeSms(rawText);
  var base = { ok: false, kind: 'unknown', raw: String(rawText || '') };
  if (!text) return base;

  var kind = null;
  if (/تم [اإأ]ضافة تحويل لحظي/.test(text) || /تم [اإأ]يداع/.test(text)) kind = 'instapay_in';
  else if (/تم تنفيذ تحويل لحظي/.test(text)) kind = 'instapay_out';
  else if (/سحب|ATM|ماكين[ةه]/i.test(text)) kind = 'atm';
  else if (/شبك[ةه] المدفوعات اللحظي[ةه]/.test(text) && /خصم/.test(text)) kind = 'instapay_bill';
  else if (/تم خصم/.test(text)) kind = 'card_purchase';
  if (!kind) return base;

  // Amount: the first number next to a currency, looking only before the balance part
  var beforeBalance = text.split(/المتاح|الرصيد/)[0];
  var amount = toNumber(firstMatch(beforeBalance, [
    new RegExp('بمبلغ\\s*' + AMOUNT),
    new RegExp('مبلغ\\s*' + AMOUNT),
    new RegExp('EGP\\s*' + AMOUNT),
    new RegExp(AMOUNT + '\\s*' + CUR)
  ]));
  if (amount == null) return base;

  var balance = toNumber(firstMatch(text, [
    new RegExp('(?:المتاح|الرصيد)\\s*(?:EGP\\s*)?' + AMOUNT)
  ]));

  var reference = firstMatch(text, [/رقم مرجعي\s*(\d+)/, /مرجع التاجر\s*(\d+)/, /مرجع\s*(\d+)/]);
  var cardLast4 = firstMatch(text, [/بطاق[ةه][^.]*?رقم\s*(\d{4})\b/]);
  var method = firstMatch(text, [/باستخدام\s*([A-Za-z][A-Za-z ]*?)\s*عند/]);
  // Spaces are sometimes missing ("عندCAIRO MARRIOTT ... يوم28/09/26")
  var merchant = firstMatch(text, [/عند\s*(.+?)\s*يوم\s*\d/, /عند\s*(.+?)\s*في\s/]);
  var counterparty = null;
  if (kind === 'instapay_in') counterparty = firstMatch(text, [/\sمن\s+(.+?)\s+رقم مرجعي/]);
  if (kind === 'instapay_out') counterparty = firstMatch(text, [/[اإ]لى\s+(.+?)\s+رقم مرجعي/]);

  var when = parseDate(text, receivedAt);

  var tx = {
    ok: true,
    kind: kind,
    direction: kind === 'instapay_in' ? 'in' : 'out',
    amount: amount,
    currency: 'EGP',
    date: when.date,
    time: when.time,
    counterparty: counterparty,
    counterpartyDisplay: displayName(counterparty),
    merchant: merchant,
    method: method,
    cardLast4: cardLast4,
    reference: reference,
    balanceAfter: balance,
    raw: String(rawText)
  };
  // Withdrawals from another bank's ATM arrive worded like a card purchase
  // ("تم خصم EGP 1000 ... عند CAIRO MARRIOTT HOTEL"). Signs: physical card (no
  // "باستخدام ..."), and a round amount. The app asks her "cash or purchase?" in one tap.
  tx.maybeCash = kind === 'card_purchase' && !method && amount >= 100 && amount % 50 === 0;
  tx.suggestedCategory = suggestCategory(tx);
  // Transfers to people and ATM cash have no obvious category: she sorts them in the app
  tx.needsReview = tx.direction === 'out' && !tx.suggestedCategory || kind === 'atm' || tx.maybeCash;
  // Stable id so the same SMS is never saved twice (Shortcuts can fire twice)
  tx.dedupeKey = reference ? kind + ':' + reference : kind + ':' + hashText(text);
  return tx;
}

/**
 * Compare a new transaction with the one saved just before it.
 * If the balance fell by more than the amount, the bank took a hidden fee
 * (e.g. 5 EGP for another bank's ATM). Returns the fee, or null.
 * When a fee shows up on a "maybeCash" transaction, it is almost certainly an
 * ATM withdrawal, so the transaction is re-labelled in place.
 *
 *   const fee = detectHiddenFee(lastSavedTx, tx);
 *   if (fee) { ...save an extra "Bank fees" row of `fee` EGP... }
 */
function detectHiddenFee(prevTx, tx) {
  if (!prevTx || prevTx.balanceAfter == null || tx.balanceAfter == null || tx.direction !== 'out') return null;
  var fee = Math.round((prevTx.balanceAfter - tx.amount - tx.balanceAfter) * 100) / 100;
  if (fee <= 0 || fee > 100) return null;   // negative = money came in between; huge = missed SMS
  if (tx.maybeCash) {
    tx.kind = 'atm';
    tx.suggestedCategory = 'Cash to sort';
    tx.needsReview = true;
  }
  tx.hiddenFee = fee;
  return fee;
}

function hashText(s) {
  var h = 5381;
  for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(16);
}

// Node export (ignored by Apps Script)
if (typeof module !== 'undefined') {
  module.exports = { parseNbeSms: parseNbeSms, detectHiddenFee: detectHiddenFee,
    normalizeSms: normalizeSms, displayName: displayName };
}
