// Tests built from real NBE samples (names and reference numbers changed).
// Run: node test.js
const assert = require('assert');
const { parseNbeSms } = require('../nbeSmsParser');

const received = new Date('2026-10-17T12:00:00');
let passed = 0;
function check(name, sms, expected) {
  const tx = parseNbeSms(sms, received);
  for (const [k, v] of Object.entries(expected)) {
    assert.deepStrictEqual(tx[k], v, `${name}: ${k} = ${JSON.stringify(tx[k])}, expected ${JSON.stringify(v)}`);
  }
  passed++;
  console.log(`ok  ${name}  ->  ${tx.kind} ${tx.direction} ${tx.amount} EGP  ${tx.date} ${tx.time}  ` +
    `${tx.counterpartyDisplay || tx.merchant || ''}  [${tx.suggestedCategory || 'to sort'}]`);
}

check('incoming InstaPay',
  'تم إضافة تحويل لحظي لبطاقتكم مسبقة الدفع بمبلغ 2000.00 جم من سارة احمد محمود علي رقم مرجعي 111111111111 يوم 15-10 الساعة 14:42 للمزيد اتصل بـ 19623',
  { kind: 'instapay_in', direction: 'in', amount: 2000, date: '2026-10-15', time: '14:42',
    counterparty: 'سارة احمد محمود علي', reference: '111111111111', suggestedCategory: 'Income', needsReview: false });

check('outgoing InstaPay (Arabic name)',
  'تم تنفيذ تحويل لحظي من بطاقتكم مسبقة الدفع بمبلغ 100.00 جم إلى احمد ا******* م**** رقم مرجعي 222222222222 يوم 15-10 الساعة 19:53 للمزيد اتصل بـ 19623',
  { kind: 'instapay_out', direction: 'out', amount: 100, date: '2026-10-15', time: '19:53',
    counterpartyDisplay: 'احمد ا. م.', reference: '222222222222', needsReview: true });

check('outgoing InstaPay (English name)',
  'تم تنفيذ تحويل لحظي من بطاقتكم مسبقة الدفع بمبلغ 510.00 جم إلى Moustafa A****** M********** A******** رقم مرجعي 333333333333 يوم 16-10 الساعة 13:25 للمزيد اتصل بـ 19623',
  { kind: 'instapay_out', amount: 510, date: '2026-10-16', counterpartyDisplay: 'Moustafa A. M. A.' });

check('card purchase (Arabic-Indic hotline, balance)',
  'تم خصم EGP 180 من بطاقة المدفوعة مقدما رقم 6429 باستخدام Mobile Payment عند FAWRY*S ALMHNDS PHAR    S يوم 15/10/26 الساعه 21:06 المتاح 1790.03EGP للمزيد إتصل ب ١٩٦٢٣',
  { kind: 'card_purchase', direction: 'out', amount: 180, date: '2026-10-15', time: '21:06',
    cardLast4: '6429', method: 'Mobile Payment', merchant: 'FAWRY*S ALMHNDS PHAR S',
    balanceAfter: 1790.03, suggestedCategory: 'Health', needsReview: false });

check('card purchase (amount written before EGP)',
  'تم خصم 180 EGP من بطاقة المدفوعة مقدما رقم 6429 باستخدام Mobile Payment عند TALABAT EGYPT يوم 15/10/26 الساعه 21:06 المتاح 1790.03EGP',
  { kind: 'card_purchase', amount: 180, merchant: 'TALABAT EGYPT', suggestedCategory: 'Food & Drinks', balanceAfter: 1790.03 });

check('InstaPay bill / recharge',
  'تم خصم مبلغ 415.73 جم لحظيا باستخدام شبكة المدفوعات اللحظية من بطاقتكم (مسبقة الدفع/المرتبات) عند Mobile Recharge يوم 17-10 الساعة 11:18 مرجع التاجر 4444444444 للمزيد اتصل بـ 19623',
  { kind: 'instapay_bill', direction: 'out', amount: 415.73, date: '2026-10-17', time: '11:18',
    merchant: 'Mobile Recharge', reference: '4444444444', suggestedCategory: 'Phone & Internet' });

check('ATM withdrawal (GUESSED format, replace with a real sample)',
  'تم سحب مبلغ 1000 جم من بطاقة المدفوعة مقدما رقم 6429 من ماكينة NBE ATM DOKKI يوم 18/10/26 الساعه 10:00 المتاح 790.03EGP',
  { kind: 'atm', direction: 'out', amount: 1000, suggestedCategory: 'Cash to sort', needsReview: true, balanceAfter: 790.03 });

{
  const tx = parseNbeSms('تم تنفيذ تحويل لحظي من بطاقتكم مسبقة الدفع بمبلغ 50.00 جم إلى احمد ا*** رقم مرجعي 555 يوم 30-12 الساعة 23:59',
    new Date('2027-01-02T09:00:00'));
  assert.strictEqual(tx.date, '2026-12-30'); passed++;
  console.log('ok  year rollover with January receivedAt -> 2026-12-30');
}

// Real ATM withdrawals at another bank's machine (two in a row, same minute, no spaces in the text)
const atm1 = 'تم خصم EGP 4200 من بطاقة الدفع المقدم رقم6429 عندCAIRO MARRIOTT HOTEL E CA يوم28/09/26 الساعة10:22 المتاح2205.93EGP للمزيد اتصل ب ١٩٦٢٣';
const atm2 = 'تم خصم EGP 1000 من بطاقة الدفع المقدم رقم6429 عندCAIRO MARRIOTT HOTEL E CA يوم28/09/26 الساعة10:22 المتاح1200.93EGP للمزيد اتصل ب ١٩٦٢٣';
check('ATM at other bank, 1st (no spaces, physical card)', atm1,
  { kind: 'card_purchase', amount: 4200, date: '2026-09-28', time: '10:22', cardLast4: '6429',
    merchant: 'CAIRO MARRIOTT HOTEL E CA', method: null, balanceAfter: 2205.93, maybeCash: true, needsReview: true });
{
  const { detectHiddenFee } = require('../nbeSmsParser');
  const first = parseNbeSms(atm1, received);
  const second = parseNbeSms(atm2, received);
  const fee = detectHiddenFee(first, second);
  assert.strictEqual(fee, 5);
  assert.strictEqual(second.kind, 'atm');
  assert.strictEqual(second.suggestedCategory, 'Cash to sort');
  passed++;
  console.log(`ok  ATM at other bank, 2nd -> balance gap reveals a ${fee} EGP fee, relabelled as ${second.kind}`);

  // A Mobile Payment (phone) purchase is never treated as possible cash
  const phone = parseNbeSms('تم خصم EGP 200 من بطاقة المدفوعة مقدما رقم 6429 باستخدام Mobile Payment عند ZARA يوم 15/10/26 الساعه 21:06 المتاح 1590.03EGP', received);
  assert.strictEqual(phone.maybeCash, false); passed++;
  console.log('ok  phone-tap purchase with round amount is not flagged as cash');

  // Money arriving between two card SMS must not look like a fee
  const fawry = parseNbeSms('تم خصم EGP 180 من بطاقة المدفوعة مقدما رقم 6429 باستخدام Mobile Payment عند X يوم 15/10/26 الساعه 21:06 المتاح 3790.03EGP', received);
  assert.strictEqual(detectHiddenFee(first, fawry), null); passed++;
  console.log('ok  balance going up in between is not counted as a fee');
}

{
  const tx = parseNbeSms('كود التحقق الخاص بك هو 123456', received);
  assert.strictEqual(tx.ok, false); passed++;
  console.log('ok  non-transaction SMS (OTP) is rejected');
}

{
  const a = parseNbeSms('تم خصم EGP 180 من بطاقة المدفوعة مقدما رقم 6429 باستخدام Mobile Payment عند X يوم 15/10/26 الساعه 21:06 المتاح 1790.03EGP', received);
  const b = parseNbeSms('تم خصم EGP 180 من بطاقة المدفوعة مقدما رقم 6429 باستخدام Mobile Payment عند X يوم 15/10/26 الساعه 21:06 المتاح 1790.03EGP', received);
  assert.strictEqual(a.dedupeKey, b.dedupeKey); passed++;
  console.log('ok  same SMS twice gives the same dedupe key');
}

console.log(`\n${passed} checks passed`);
