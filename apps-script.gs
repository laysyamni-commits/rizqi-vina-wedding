/**
 * RSVP backend for the Rizqi & Vina invitation.
 *
 * Paste this file into Extensions > Apps Script of a Google Sheet,
 * then deploy it as a web app (see README.md).
 *
 * POST  (text/plain JSON) {name, attendance, guests, message}  -> adds one row
 * GET   ?action=wishes&limit=50                               -> newest wishes as JSON
 *
 * rapikanSheet(): run it once from the editor (Run button) to style the
 * RSVP tab and to add a "Ringkasan" summary tab. You can run it again at
 * any time. It changes only the look, never the data.
 */

var SHEET_NAME = 'RSVP';
var HEADERS = ['Waktu', 'Nama', 'Kehadiran', 'Jumlah tamu', 'Ucapan', 'Tampilkan'];

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    styleRsvp_(sh);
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


/* ---------------------------------------------------------------------------
 * Look of the sheet: colours of the invitation (burgundy, cream, gold).
 * ------------------------------------------------------------------------- */

var C = {
  wine: '#5e1a28',      // burgundy
  cream: '#f8f0e2',
  ivory: '#fffdf8',
  gold: '#b8892f',
  ink: '#3a2a2c',
  muted: '#8c7a7c',
  yesBg: '#e6eddc', yesFg: '#3f5a2a',
  noBg: '#f6e3e5', noFg: '#8a2a3a'
};

function rapikanSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone('Asia/Jakarta');
  var sh = sheet_();
  styleRsvp_(sh);
  styleSummary_(ss);
  ss.setActiveSheet(sh);
}

function styleRsvp_(sh) {
  var cols = HEADERS.length;
  if (sh.getMaxRows() < 500) sh.insertRowsAfter(sh.getMaxRows(), 500 - sh.getMaxRows());
  var rows = sh.getMaxRows();
  var all = sh.getRange(1, 1, rows, cols);
  var body = sh.getRange(2, 1, rows - 1, cols);

  sh.setTabColor(C.wine);
  sh.setHiddenGridlines(true);
  sh.setFrozenRows(1);

  // Whole table
  all.setFontFamily('Manrope').setFontSize(10).setFontColor(C.ink)
     .setVerticalAlignment('middle');

  // Header
  sh.getRange(1, 1, 1, cols).setValues([HEADERS])
    .setFontFamily('Playfair Display').setFontSize(11).setFontWeight('bold')
    .setFontColor(C.cream).setBackground(C.wine)
    .setHorizontalAlignment('center');
  sh.setRowHeight(1, 44);

  // Alternate row colours
  sh.getBandings().forEach(function (b) { b.remove(); });
  var band = all.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
  band.setHeaderRowColor(C.wine).setFirstRowColor(C.ivory).setSecondRowColor(C.cream);

  // Columns: width, alignment and number formats
  var widths = [150, 190, 120, 105, 380, 95];
  widths.forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  sh.getRange(2, 1, rows - 1, 1).setNumberFormat('dd mmm yyyy, HH:mm')
    .setHorizontalAlignment('center').setFontColor(C.muted);
  sh.getRange(2, 2, rows - 1, 1).setFontWeight('bold');
  sh.getRange(2, 3, rows - 1, 1).setHorizontalAlignment('center').setFontWeight('bold');
  sh.getRange(2, 4, rows - 1, 1).setHorizontalAlignment('center').setNumberFormat('0" orang";;"–"');
  sh.getRange(2, 5, rows - 1, 1).setWrap(true).setFontStyle('italic');
  sh.getRange(2, 6, rows - 1, 1).setHorizontalAlignment('center')
    .setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());

  // Thin gold line under the header and around the table
  all.setBorder(true, true, true, true, false, false, C.gold, SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange(1, 1, 1, cols).setBorder(null, null, true, null, null, null, C.gold, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);

  // Colour by answer; grey out wishes hidden from the website
  var att = sh.getRange(2, 3, rows - 1, 1);
  var rowsAE = sh.getRange(2, 1, rows - 1, 5);
  sh.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=AND($B2<>"",$F2=FALSE)')
      .setFontColor('#b3a6a8').setStrikethrough(true).setRanges([rowsAE]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Hadir')
      .setBackground(C.yesBg).setFontColor(C.yesFg).setRanges([att]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Berhalangan')
      .setBackground(C.noBg).setFontColor(C.noFg).setRanges([att]).build()
  ]);
}

function styleSummary_(ss) {
  var name = 'Ringkasan';
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).breakApart();
  sh.clear();
  sh.clearConditionalFormatRules();
  sh.setTabColor(C.gold);
  sh.setHiddenGridlines(true);
  if (sh.getMaxColumns() > 4) sh.deleteColumns(5, sh.getMaxColumns() - 4);
  if (sh.getMaxRows() > 14) sh.deleteRows(15, sh.getMaxRows() - 14);
  sh.setColumnWidth(1, 28).setColumnWidth(2, 240).setColumnWidth(3, 170).setColumnWidth(4, 28);
  sh.getRange(1, 1, sh.getMaxRows(), 4).setBackground(C.cream)
    .setFontFamily('Manrope').setFontColor(C.ink).setVerticalAlignment('middle');

  // Title
  sh.setRowHeight(1, 20);
  sh.getRange('B2:C2').merge().setValue('Rizqi & Vina')
    .setFontFamily('Playfair Display').setFontSize(26).setFontStyle('italic')
    .setFontColor(C.wine).setHorizontalAlignment('center');
  sh.setRowHeight(2, 56);
  sh.getRange('B3:C3').merge().setValue('MINGGU, 10 JANUARI 2027  ·  MASJID NURUL FALAH')
    .setFontSize(9).setFontColor(C.gold).setFontWeight('bold').setHorizontalAlignment('center');
  sh.setRowHeight(3, 24);
  sh.setRowHeight(4, 14);

  // Numbers
  var src = "'" + SHEET_NAME + "'!";
  var items = [
    ['Total konfirmasi', '=COUNTA(' + src + 'B2:B)', '0'],
    ['Hadir', '=COUNTIF(' + src + 'C2:C,"Hadir")', '0" konfirmasi"'],
    ['Berhalangan', '=COUNTIF(' + src + 'C2:C,"Berhalangan")', '0" konfirmasi"'],
    ['Perkiraan jumlah tamu', '=SUM(' + src + 'D2:D)', '0" orang"'],
    ['Ucapan & doa masuk', '=COUNTIF(' + src + 'E2:E,"?*")', '0'],
    ['Konfirmasi terakhir', '=IF(COUNTA(' + src + 'A2:A)=0,"–",MAX(' + src + 'A2:A))', 'dd mmm yyyy, HH:mm']
  ];
  items.forEach(function (it, i) {
    var r = 5 + i;
    sh.setRowHeight(r, 40);
    sh.getRange(r, 2).setValue(it[0]).setFontSize(11).setBackground(C.ivory);
    sh.getRange(r, 3).setFormula(it[1]).setNumberFormat(it[2])
      .setFontFamily('Playfair Display').setFontSize(16).setFontWeight('bold')
      .setFontColor(C.wine).setHorizontalAlignment('right').setBackground(C.ivory);
    sh.getRange(r, 2, 1, 2).setBorder(true, true, true, true, false, false, '#e8d9c0', SpreadsheetApp.BorderStyle.SOLID);
  });
  sh.getRange(6, 3).setFontColor(C.yesFg);
  sh.getRange(7, 3).setFontColor(C.noFg);
  sh.getRange(5 + items.length - 1, 3).setFontSize(11);

  sh.getRange('B12:C12').merge()
    .setValue('Angka di atas diperbarui otomatis setiap ada konfirmasi baru.')
    .setFontSize(9).setFontStyle('italic').setFontColor(C.muted).setHorizontalAlignment('center');

  ss.setActiveSheet(sh);
  ss.moveActiveSheet(1);
}
