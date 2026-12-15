/**
 * RSVP backend for the Rizqi & Vina invitation.
 *
 * Paste this file into Extensions > Apps Script of a Google Sheet,
 * then deploy it as a web app (see README.md).
 *
 * POST  (text/plain JSON) {name, attendance, guests, message}  -> adds one row
 * GET   ?action=wishes&limit=50                               -> newest wishes as JSON
 *
 * rapikanSheet(): run it from the editor (Run button) to style the RSVP tab,
 * add the "No" column and the "Ringkasan" summary tab. You can run it again
 * at any time. It never changes the guests' data. When the sheet is already
 * styled, it keeps your own fonts, font sizes and column widths.
 */

var SHEET_NAME = 'RSVP';
var SUMMARY_NAME = 'Ringkasan';
var HEADERS = ['No', 'Waktu', 'Nama', 'Kehadiran', 'Jumlah tamu', 'Ucapan', 'Tampilkan'];

// Argument separator of formulas: ',' in English sheets, ';' in Indonesian
// (and other comma-decimal) sheets. rapikanSheet() checks it first.
var SEP = ',';

// Write a formula with the separator this sheet uses. The formulas here have
// no commas inside text, so every comma is an argument separator.
function f_(formula) { return formula.replace(/,/g, SEP); }

function detectSep_(sh) {
  var cell = sh.getRange(sh.getMaxRows(), 1);
  cell.setFormula('=IF(1,1,0)');
  SpreadsheetApp.flush();
  var ok = String(cell.getDisplayValue()) === '1';
  cell.clearContent();
  SEP = ok ? ',' : ';';
  return SEP;
}

var C = {
  wine: '#5e1a28',      // burgundy
  cream: '#f8f0e2',
  ivory: '#fffdf8',
  gold: '#b8892f',
  line: '#e3cfa9',      // thin lines inside the table
  ink: '#3a2a2c',
  muted: '#8c7a7c',
  yesBg: '#e6eddc', yesFg: '#3f5a2a',
  noBg: '#f6e3e5', noFg: '#8a2a3a'
};

/* ---------------------------------------------------------------------------
 * Web app
 * ------------------------------------------------------------------------- */

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var d = JSON.parse(e.postData.contents || '{}');
    var name = clean_(d.name, 80);
    if (!name) return json_({ ok: false, error: 'name' });
    var attendance = d.attendance === 'Hadir' ? 'Hadir' : 'Berhalangan';
    var guests = attendance === 'Hadir' ? Math.min(5, Math.max(1, parseInt(d.guests, 10) || 1)) : 0;
    addRow_(sheet_(), {
      'Waktu': new Date(),
      'Nama': name,
      'Kehadiran': attendance,
      'Jumlah tamu': guests,
      'Ucapan': clean_(d.message, 500),
      'Tampilkan': true
    });
    return json_({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  var limit = Math.min(200, parseInt((e && e.parameter.limit) || '50', 10) || 50);
  var sh = sheet_();
  var m = columns_(sh);
  var rows = sh.getDataRange().getValues().slice(1);
  var wishes = [];
  for (var i = rows.length - 1; i >= 0 && wishes.length < limit; i--) {
    var r = rows[i];
    var name = r[m['Nama']];
    var show = r[m['Tampilkan']];
    if (!name || show === false || String(show).toUpperCase() === 'FALSE') continue;
    var att = r[m['Kehadiran']];
    wishes.push({
      name: String(name).replace(/^'/, ''),
      tag: att === 'Hadir' ? 'Hadir · ' + r[m['Jumlah tamu']] + ' orang' : 'Berhalangan',
      text: String(r[m['Ucapan']] || '').replace(/^'/, '') || 'Selamat berbahagia!'
    });
  }
  return json_({ wishes: wishes });
}

/* ---------------------------------------------------------------------------
 * Sheet data
 * ------------------------------------------------------------------------- */

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    styleRsvp_(sh, true);
  }
  addNoColumn_(sh);
  return sh;
}

// Column positions by header name (0-based), so the order can change later.
function columns_(sh) {
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  var m = {};
  head.forEach(function (v, i) { m[String(v).trim()] = i; });
  return m;
}

// Older sheets have no "No" column: add it in front and number the rows.
function addNoColumn_(sh) {
  if (String(sh.getRange(1, 1).getValue()).trim() === 'No') return;
  sh.insertColumnBefore(1);
  var last = Math.max(sh.getLastRow(), 1);
  sh.getRange(1, 2, last, 1).copyTo(sh.getRange(1, 1, last, 1), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  sh.getRange(1, 1).setValue('No');
  if (last > 1) {
    sh.getRange(2, 1, last - 1, 1).setFormula('=ROW()-1')
      .setNumberFormat('0').setHorizontalAlignment('center');
  }
  sh.setColumnWidth(1, 52);
}

// Add one guest row. It takes the look of the row above it (your fonts and sizes).
function addRow_(sh, values) {
  var m = columns_(sh);
  var cols = sh.getLastColumn();
  var row = sh.getLastRow() + 1;
  if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 100);

  var data = [];
  for (var i = 0; i < cols; i++) data.push('');
  Object.keys(values).forEach(function (k) { if (k in m) data[m[k]] = values[k]; });

  var target = sh.getRange(row, 1, 1, cols);
  if (row > 2) {
    var prev = sh.getRange(row - 1, 1, 1, cols);
    target.setFontFamilies(prev.getFontFamilies())
      .setFontSizes(prev.getFontSizes())
      .setFontWeights(prev.getFontWeights())
      .setFontStyles(prev.getFontStyles())
      .setFontColors(prev.getFontColors())
      .setHorizontalAlignments(prev.getHorizontalAlignments())
      .setVerticalAlignments(prev.getVerticalAlignments())
      .setNumberFormats(prev.getNumberFormats())
      .setWraps(prev.getWraps())
      .setDataValidations(prev.getDataValidations());
  }
  target.setValues([data]);
  if ('No' in m) sh.getRange(row, m['No'] + 1).setFormula('=ROW()-1');
  tableFrame_(sh);
}

/* ---------------------------------------------------------------------------
 * Look of the sheet: colours of the invitation (burgundy, cream, gold).
 * ------------------------------------------------------------------------- */

function rapikanSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone('Asia/Jakarta');
  var sh = ss.getSheetByName(SHEET_NAME);
  // A burgundy header means the sheet was styled before: keep the user's fonts.
  var styledBefore = !!sh && String(sh.getRange(1, 1).getBackground()).toLowerCase() === C.wine;
  sh = sheet_();
  detectSep_(sh);
  styleRsvp_(sh, !styledBefore);
  styleSummary_(ss);
  ss.setActiveSheet(sh);
}

function styleRsvp_(sh, fresh) {
  var m = columns_(sh);
  var cols = sh.getLastColumn();
  if (sh.getMaxRows() < 1000) sh.insertRowsAfter(sh.getMaxRows(), 1000 - sh.getMaxRows());
  var rows = sh.getMaxRows();
  var col = function (name) { return sh.getRange(2, m[name] + 1, rows - 1, 1); };

  sh.setTabColor(C.wine);
  sh.setHiddenGridlines(true);
  sh.setFrozenRows(1);

  if (fresh) {
    // Fonts and sizes: only on a new sheet, so your own changes stay.
    sh.getRange(1, 1, rows, cols).setFontFamily('Manrope').setFontSize(10).setFontColor(C.ink);
    sh.getRange(1, 1, 1, cols).setFontFamily('Playfair Display').setFontSize(11).setFontWeight('bold');
    col('Waktu').setFontColor(C.muted);
    col('Nama').setFontWeight('bold');
    col('Kehadiran').setFontWeight('bold');
    col('Ucapan').setFontStyle('italic');
    var widths = { 'No': 52, 'Waktu': 150, 'Nama': 190, 'Kehadiran': 120, 'Jumlah tamu': 105, 'Ucapan': 380, 'Tampilkan': 95 };
    Object.keys(widths).forEach(function (k) { if (k in m) sh.setColumnWidth(m[k] + 1, widths[k]); });
    sh.setRowHeight(1, 44);
  }

  // Header colours
  sh.getRange(1, 1, 1, cols).setFontColor(C.cream).setBackground(C.wine)
    .setHorizontalAlignment('center').setVerticalAlignment('middle');

  // Column formats (they show only where there is data)
  sh.getRange(2, 1, rows - 1, cols).setVerticalAlignment('middle');
  col('No').setHorizontalAlignment('center').setNumberFormat('0');
  col('Waktu').setHorizontalAlignment('center').setNumberFormat('dd mmm yyyy, HH:mm');
  col('Kehadiran').setHorizontalAlignment('center');
  col('Jumlah tamu').setHorizontalAlignment('center').setNumberFormat('0" orang";;"–"');
  col('Ucapan').setWrap(true);
  col('Tampilkan').setHorizontalAlignment('center');

  // Colour by answer; grey out wishes hidden from the website
  var letter = function (name) { return String.fromCharCode(65 + m[name]); };
  sh.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(f_('=AND($' + letter('Nama') + '2<>"",$' + letter('Tampilkan') + '2=FALSE)'))
      .setFontColor('#b3a6a8').setStrikethrough(true)
      .setRanges([sh.getRange(2, 1, rows - 1, cols - 1)]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Hadir')
      .setBackground(C.yesBg).setFontColor(C.yesFg).setRanges([col('Kehadiran')]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Berhalangan')
      .setBackground(C.noBg).setFontColor(C.noFg).setRanges([col('Kehadiran')]).build()
  ]);

  tableFrame_(sh);
}

// Borders, row colours and check boxes cover only the rows with data,
// so the table grows neatly with every new guest.
function tableFrame_(sh) {
  var m = columns_(sh);
  var cols = sh.getLastColumn();
  var last = Math.max(sh.getLastRow(), 2);
  var rows = sh.getMaxRows();
  var table = sh.getRange(1, 1, last, cols);

  // Clean the empty rows below the table
  if (rows > last) {
    sh.getRange(last + 1, 1, rows - last, cols)
      .setBorder(false, false, false, false, false, false)
      .clearDataValidations()
      .setBackground(null);
  }

  // Row colours
  sh.getBandings().forEach(function (b) { b.remove(); });
  table.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false)
    .setHeaderRowColor(C.wine).setFirstRowColor(C.ivory).setSecondRowColor(C.cream);

  // Thin lines on every cell, a strong gold frame, a gold line under the header
  table.setBorder(true, true, true, true, true, true, C.line, SpreadsheetApp.BorderStyle.SOLID);
  table.setBorder(true, true, true, true, null, null, C.gold, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  sh.getRange(1, 1, 1, cols).setBorder(null, null, true, null, null, null, C.gold, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);

  // Check boxes only on rows with data
  if ('Tampilkan' in m && sh.getLastRow() > 1) {
    sh.getRange(2, m['Tampilkan'] + 1, sh.getLastRow() - 1, 1)
      .setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
  }
}

function styleSummary_(ss) {
  var sh = ss.getSheetByName(SUMMARY_NAME);
  var isNew = !sh;
  if (isNew) sh = ss.insertSheet(SUMMARY_NAME);

  var m = columns_(ss.getSheetByName(SHEET_NAME));
  var ref = function (name) {
    var L = String.fromCharCode(65 + m[name]);
    return "'" + SHEET_NAME + "'!" + L + '2:' + L;
  };
  var items = [
    ['Total konfirmasi', '=COUNTA(' + ref('Nama') + ')', '0'],
    ['Hadir', '=COUNTIF(' + ref('Kehadiran') + ',"Hadir")', '0" konfirmasi"'],
    ['Berhalangan', '=COUNTIF(' + ref('Kehadiran') + ',"Berhalangan")', '0" konfirmasi"'],
    ['Perkiraan jumlah tamu', '=SUM(' + ref('Jumlah tamu') + ')', '0" orang"'],
    ['Ucapan & doa masuk', '=COUNTIF(' + ref('Ucapan') + ',"?*")', '0'],
    ['Konfirmasi terakhir', '=IF(COUNTA(' + ref('Waktu') + ')=0,"–",MAX(' + ref('Waktu') + '))', 'dd mmm yyyy, HH:mm']
  ];

  if (!isNew) {
    // The tab exists: update the formulas only, keep your own look.
    items.forEach(function (it, i) { sh.getRange(5 + i, 3).setFormula(f_(it[1])); });
    return;
  }

  sh.setTabColor(C.gold);
  sh.setHiddenGridlines(true);
  if (sh.getMaxColumns() > 4) sh.deleteColumns(5, sh.getMaxColumns() - 4);
  if (sh.getMaxRows() > 14) sh.deleteRows(15, sh.getMaxRows() - 14);
  sh.setColumnWidth(1, 28).setColumnWidth(2, 240).setColumnWidth(3, 170).setColumnWidth(4, 28);
  sh.getRange(1, 1, sh.getMaxRows(), 4).setBackground(C.cream)
    .setFontFamily('Manrope').setFontColor(C.ink).setVerticalAlignment('middle');

  sh.setRowHeight(1, 20);
  sh.getRange('B2:C2').merge().setValue('Rizqi & Vina')
    .setFontFamily('Playfair Display').setFontSize(26).setFontStyle('italic')
    .setFontColor(C.wine).setHorizontalAlignment('center');
  sh.setRowHeight(2, 56);
  sh.getRange('B3:C3').merge().setValue('MINGGU, 10 JANUARI 2027  ·  MASJID NURUL FALAH')
    .setFontSize(9).setFontColor(C.gold).setFontWeight('bold').setHorizontalAlignment('center');
  sh.setRowHeight(3, 24);
  sh.setRowHeight(4, 14);

  items.forEach(function (it, i) {
    var r = 5 + i;
    sh.setRowHeight(r, 40);
    sh.getRange(r, 2).setValue(it[0]).setFontSize(11).setBackground(C.ivory);
    sh.getRange(r, 3).setFormula(f_(it[1])).setNumberFormat(it[2])
      .setFontFamily('Playfair Display').setFontSize(16).setFontWeight('bold')
      .setFontColor(C.wine).setHorizontalAlignment('right').setBackground(C.ivory);
  });
  sh.getRange(5, 2, items.length, 2)
    .setBorder(true, true, true, true, false, true, C.line, SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange(5, 2, items.length, 2)
    .setBorder(true, true, true, true, null, null, C.gold, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  sh.getRange(6, 3).setFontColor(C.yesFg);
  sh.getRange(7, 3).setFontColor(C.noFg);
  sh.getRange(5 + items.length - 1, 3).setFontSize(11);

  sh.getRange('B12:C12').merge()
    .setValue('Angka di atas diperbarui otomatis setiap ada konfirmasi baru.')
    .setFontSize(9).setFontStyle('italic').setFontColor(C.muted).setHorizontalAlignment('center');

  ss.setActiveSheet(sh);
  ss.moveActiveSheet(1);
}

/* ---------------------------------------------------------------------------
 * Helpers
 * ------------------------------------------------------------------------- */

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
