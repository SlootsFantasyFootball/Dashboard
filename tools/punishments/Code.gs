/**
 * Backdoor Sloots: punishment suggestions and votes.
 * Lives inside a Google Sheet (Extensions > Apps Script). Setup steps: tools/punishments/SETUP.md
 * The site reads and writes through this script's web app link. It can only touch the sheet it is attached to.
 * To remove an idea, delete its row. To hide one, type anything in its Hidden column.
 * @OnlyCurrentDoc
 */
var OWNERS = ['Arnold', 'Brad', 'Bryan', 'Chris B', 'Chris M', 'Conor', 'Harrison', 'Justin', 'Kyle', 'Luke', 'Shears', 'Zane'];
var VERSION = 2;
var MAX_LEN = 140, MAX_IDEAS = 100, MAX_PER_HOUR = 20;
var HEAD = ['ID', 'Added', 'Suggestion', 'Suggested by', 'Votes', 'Hidden'];

function doGet() { return reply_(function () { return {}; }); }

function doPost(e) {
  return reply_(function () {
    var q = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) throw new Error('Busy, try again.');
    try {
      if (q.a === 'add') return add_(q);
      if (q.a === 'vote') { vote_(q); return {}; }
      throw new Error('Unknown request.');
    } finally { SpreadsheetApp.flush(); lock.releaseLock(); }
  });
}

function reply_(fn) {
  var out;
  try { out = fn(); out.ok = true; out.ver = VERSION; out.items = list_(); }
  catch (err) { out = { ok: false, error: String(err.message || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), s = ss.getSheetByName('Punishments');
  if (!s) {
    s = ss.insertSheet('Punishments');
    s.appendRow(HEAD); s.setFrozenRows(1); s.setColumnWidth(3, 420); s.setColumnWidth(5, 260);
  }
  return s;
}

function rows_() {
  var s = sheet_(), n = s.getLastRow() - 1;
  return n < 1 ? [] : s.getRange(2, 1, n, HEAD.length).getValues();
}

function names_(v) {
  return String(v || '').split(',').map(function (x) { return x.trim(); })
    .filter(function (x, i, a) { return OWNERS.indexOf(x) >= 0 && a.indexOf(x) === i; });
}

function list_() {
  return rows_().filter(function (r) { return r[0] && r[2] && !r[5]; }).map(function (r) {
    return { id: String(r[0]), t: new Date(r[1]).getTime() || 0, text: String(r[2]), by: String(r[3] || ''), v: names_(r[4]) };
  });
}

function norm_(t) { return String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }

function add_(q) {
  // Sheets runs anything starting with = as a formula, so leading symbols are dropped
  var text = String(q.text || '').replace(/\s+/g, ' ').replace(/^[\s=+\-@']+/, '').trim(), by = OWNERS.indexOf(q.by) >= 0 ? q.by : '';
  if (text.length < 3) throw new Error('Type a punishment first.');
  if (text.length > MAX_LEN) throw new Error('Keep it under ' + MAX_LEN + ' characters.');
  var rows = rows_(), hourAgo = Date.now() - 3600000;
  if (rows.some(function (r) { return !r[5] && norm_(r[2]) === norm_(text); })) throw new Error('Someone already suggested that one.');
  if (rows.filter(function (r) { return !r[5]; }).length >= MAX_IDEAS) throw new Error('The suggestion box is full.');
  if (rows.filter(function (r) { return new Date(r[1]).getTime() > hourAgo; }).length >= MAX_PER_HOUR) throw new Error('Too many suggestions right now. Try again in an hour.');
  var id = Utilities.getUuid().slice(0, 8), s = sheet_();
  s.getRange(s.getLastRow() + 1, 1, 1, HEAD.length).setNumberFormats([['@', 'yyyy-mm-dd hh:mm', '@', '@', '@', '@']])
    .setValues([[id, new Date(), text, by, by, '']]);
  return { id: id };
}

function vote_(q) {
  if (OWNERS.indexOf(q.by) < 0) throw new Error('Pick your name first.');
  var rows = rows_();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]) !== String(q.id) || rows[i][5]) continue;
    var v = names_(rows[i][4]).filter(function (x) { return x !== q.by; });
    if (q.on) v.push(q.by);
    sheet_().getRange(i + 2, 5).setNumberFormat('@').setValue(v.join(', '));
    return;
  }
  throw new Error('That idea was removed.');
}
