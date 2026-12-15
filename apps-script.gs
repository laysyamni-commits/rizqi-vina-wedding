/**
 * RSVP backend for the Rizqi & Vina invitation.
 *
 * Paste this file into Extensions > Apps Script of a Google Sheet,
 * then deploy it as a web app (see README.md).
 *
 * POST  (text/plain JSON) {name, attendance, guests, message}  -> adds one row
 * GET   ?action=wishes&limit=50                               -> newest wishes as JSON
 */

var SHEET_NAME = 'RSVP';
var HEADERS = ['Waktu', 'Nama', 'Kehadiran', 'Jumlah tamu', 'Ucapan', 'Tampilkan'];

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  }
  return sh;
}

function clean_(value, max) {
  var s = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  // A leading = + - @ makes the sheet read the cell as a formula.
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s.slice(0, max);
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var d = JSON.parse(e.postData.contents || '{}');
    var name = clean_(d.name, 80);
    if (!name) return json_({ ok: false, error: 'name' });
    var attendance = d.attendance === 'Hadir' ? 'Hadir' : 'Berhalangan';
    var guests = attendance === 'Hadir' ? Math.min(5, Math.max(1, parseInt(d.guests, 10) || 1)) : 0;
    sheet_().appendRow([new Date(), name, attendance, guests, clean_(d.message, 500), true]);
    return json_({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  var limit = Math.min(200, parseInt((e && e.parameter.limit) || '50', 10) || 50);
  var rows = sheet_().getDataRange().getValues().slice(1);
  var wishes = [];
  for (var i = rows.length - 1; i >= 0 && wishes.length < limit; i--) {
    var r = rows[i];
    var show = r[5] !== false && String(r[5]).toUpperCase() !== 'FALSE';
    if (!show || !r[1]) continue;
    wishes.push({
      name: String(r[1]).replace(/^'/, ''),
      tag: r[2] === 'Hadir' ? 'Hadir · ' + r[3] + ' orang' : 'Berhalangan',
      text: String(r[4] || '').replace(/^'/, '') || 'Selamat berbahagia!'
    });
  }
  return json_({ wishes: wishes });
}
