/**
 * EIGER 2077 - Self Assessment Cloud Sync
 * Spreadsheet bersama: Self Assessment Eiger 2077
 * Deploy: Web app | Execute as: Me | Who has access: Anyone
 */
const ASSESSMENT_SPREADSHEET_ID = '1ViIjtWB2b4MzfJ6HqgWweE1DNMkrrxiBpa2p0Izr3PU';
const ASSESSMENT_SHEET_NAME = 'AssessmentData';
const ASSESSMENT_HEADERS = ['ID', 'Record JSON', 'Synced At'];

function assessmentSheet_() {
  const ss = SpreadsheetApp.openById(ASSESSMENT_SPREADSHEET_ID);
  let sheet = ss.getSheetByName(ASSESSMENT_SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(ASSESSMENT_SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, ASSESSMENT_HEADERS.length).setValues([ASSESSMENT_HEADERS]);
    sheet.setFrozenRows(1);
  } else {
    const headers = sheet.getRange(1, 1, 1, ASSESSMENT_HEADERS.length).getDisplayValues()[0];
    if (headers[0] !== 'ID' || headers[1] !== 'Record JSON') {
      throw new Error('Header sheet AssessmentData tidak sesuai. Gunakan kolom A: ID, B: Record JSON, C: Synced At.');
    }
  }
  return sheet;
}

function assessmentId_(record) {
  return String(record.id || [record.name || '', record.period || '', record.week || '', record.submittedAt || ''].join('|'));
}

function output_(payload, callback) {
  const body = JSON.stringify(payload).replace(/</g, '\\u003c');
  if (callback && /^[A-Za-z_$][0-9A-Za-z_$]*$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + body + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const params = e && e.parameter ? e.parameter : {};
  const callback = params.callback || '';
  try {
    const sheet = assessmentSheet_();
    if (params.action === 'ping') {
      return output_({
        ok: true,
        service: 'EIGER2077_ASSESSMENT_SYNC',
        spreadsheet: ASSESSMENT_SPREADSHEET_ID,
        sheet: ASSESSMENT_SHEET_NAME,
        lastRow: sheet.getLastRow(),
        time: new Date().toISOString()
      }, callback);
    }

    const lastRow = sheet.getLastRow();
    const records = [];
    if (lastRow > 1) {
      const values = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
      values.forEach(row => {
        if (!row[1]) return;
        try {
          const record = JSON.parse(String(row[1]));
          record.id = assessmentId_(record);
          records.push(record);
        } catch (parseError) {
          // Lewati baris JSON rusak; data lain tetap dibaca.
        }
      });
    }
    return output_({ ok: true, records: records, count: records.length }, callback);
  } catch (err) {
    return output_({ ok: false, error: String(err.message || err), records: [] }, callback);
  }
}

function doPost(e) {
  let lock;
  try {
    const raw = e && e.postData ? e.postData.contents : '';
    const payload = JSON.parse(raw || '{}');
    if (payload.action !== 'append' || !Array.isArray(payload.records)) {
      throw new Error('Format kiriman tidak valid. action harus append dan records harus berupa array.');
    }

    const sheet = assessmentSheet_();
    lock = LockService.getScriptLock();
    lock.waitLock(20000);

    const existingIds = new Set();
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues()
        .forEach(row => existingIds.add(String(row[0])));
    }

    const newRows = [];
    payload.records.forEach(record => {
      if (!record || !record.name || !record.submittedAt || !Array.isArray(record.answers)) return;
      const id = assessmentId_(record);
      if (existingIds.has(id)) return;
      record.id = id;
      newRows.push([id, JSON.stringify(record), new Date()]);
      existingIds.add(id);
    });

    if (newRows.length) {
      sheet.getRange(sheet.getLastRow() + 1, 1, newRows.length, 3).setValues(newRows);
      SpreadsheetApp.flush();
    }
    return output_({ ok: true, added: newRows.length, total: existingIds.size });
  } catch (err) {
    return output_({ ok: false, error: String(err.message || err) });
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock();
  }
}

/**
 * Jalankan sekali dari editor Apps Script untuk meminta izin spreadsheet.
 * Setelah berhasil, deploy ulang sebagai Web App versi baru.
 */
function testConnection() {
  const sheet = assessmentSheet_();
  Logger.log('Koneksi OK. Spreadsheet: ' + ASSESSMENT_SPREADSHEET_ID);
  Logger.log('Sheet: ' + ASSESSMENT_SHEET_NAME + ' | Last row: ' + sheet.getLastRow());
  return 'Koneksi Google Spreadsheet berhasil.';
}
