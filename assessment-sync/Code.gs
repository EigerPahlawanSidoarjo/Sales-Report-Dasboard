/**
 * EIGER 2077 - Self Assessment Cloud Sync
 * Semua perangkat menggunakan satu spreadsheet pusat.
 */
const ASSESSMENT_SPREADSHEET_ID = '1ViIjtWB2b4MzfJ6HqgWweE1DNMkrrxiBpa2p0Izr3PU';
const ASSESSMENT_SHEET_NAME = 'AssessmentData';
const ASSESSMENT_HEADERS = ['ID', 'Record JSON', 'Synced At', 'Waktu Submit', 'Nama Sales', 'Periode', 'Week', 'Rata-rata Nilai'];
const ANSWER_SHEET_NAME = 'AssessmentAnswers';
const ANSWER_HEADERS = ['Submission ID', 'Waktu Submit', 'Nama Sales', 'Periode', 'Week', 'Pertanyaan', 'Jenis Jawaban', 'Jawaban'];

function assessmentSheet_() {
  const ss = SpreadsheetApp.openById(ASSESSMENT_SPREADSHEET_ID);
  let sheet = ss.getSheetByName(ASSESSMENT_SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(ASSESSMENT_SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, ASSESSMENT_HEADERS.length).setValues([ASSESSMENT_HEADERS]);
    sheet.setFrozenRows(1);
  } else {
    const headers = sheet.getRange(1, 1, 1, 2).getDisplayValues()[0];
    if (headers[0] !== 'ID' || headers[1] !== 'Record JSON') {
      throw new Error('Header AssessmentData tidak sesuai. Pastikan kolom A=ID dan B=Record JSON.');
    }
    sheet.getRange(1, 1, 1, ASSESSMENT_HEADERS.length).setValues([ASSESSMENT_HEADERS]);
  }
  return sheet;
}

function assessmentAnswerSheet_() {
  const ss = SpreadsheetApp.openById(ASSESSMENT_SPREADSHEET_ID);
  let sheet = ss.getSheetByName(ANSWER_SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(ANSWER_SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, ANSWER_HEADERS.length).setValues([ANSWER_HEADERS]);
    sheet.setFrozenRows(1);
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
  const p = e && e.parameter ? e.parameter : {};
  const callback = p.callback || '';
  try {
    const sheet = assessmentSheet_();
    // Jalur alternatif GET untuk browser yang gagal mengirim POST lintas-domain.
    // doPost tetap dipakai sebagai handler bersama karena payload dikirim sebagai parameter form.
    if (p.action === 'append') return doPost(e);
    if (p.action === 'ping') {
      const props = PropertiesService.getScriptProperties();
      return output_({
        ok: true,
        service: 'EIGER2077_ASSESSMENT_SYNC',
        spreadsheet: ASSESSMENT_SPREADSHEET_ID,
        sheet: ASSESSMENT_SHEET_NAME,
        lastRow: sheet.getLastRow(),
        answerLastRow: assessmentAnswerSheet_().getLastRow(),
        lastPostAt: props.getProperty('LAST_POST_AT') || '',
        lastPostStatus: props.getProperty('LAST_POST_STATUS') || 'Belum ada POST diterima',
        lastPostAdded: props.getProperty('LAST_POST_ADDED') || '0',
        time: new Date().toISOString()
      }, callback);
    }
    const records = [];
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      sheet.getRange(2, 1, lastRow - 1, 2).getValues().forEach(row => {
        if (!row[1]) return;
        try {
          const record = JSON.parse(String(row[1]));
          record.id = assessmentId_(record);
          records.push(record);
        } catch (err) {}
      });
    }
    return output_({ok:true, records:records, count:records.length}, callback);
  } catch (err) {
    return output_({ok:false, error:String(err.message || err), records:[]}, callback);
  }
}

function doPost(e) {
  let lock;
  const props = PropertiesService.getScriptProperties();
  try {
    const raw = e && e.postData ? e.postData.contents : '';
    const form = e && e.parameter ? e.parameter : {};
    let payload;
    // Untuk POST JSON, baca postData. Untuk GET/form-urlencoded, baca parameter payload.
    if (raw && raw.trim()) {
      payload = JSON.parse(raw);
    } else {
      payload = JSON.parse(form.payload || '{}');
    }
    if (payload.action !== 'append' || !Array.isArray(payload.records)) {
      throw new Error('Payload tidak valid: action=append dan records=array wajib ada.');
    }

    const sheet = assessmentSheet_();
    lock = LockService.getScriptLock();
    lock.waitLock(20000);

    const existingIds = new Set();
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues().forEach(row => existingIds.add(String(row[0])));
    }

    const newRows = [];
    const answerRows = [];
    let rejected = 0;
    payload.records.forEach(record => {
      if (!record || !record.name || !record.submittedAt || !Array.isArray(record.answers)) {
        rejected++;
        return;
      }
      const id = assessmentId_(record);
      if (existingIds.has(id)) return;
      record.id = id;
      newRows.push([
        id, JSON.stringify(record), new Date(),
        record.submittedAt, record.name, record.period || '',
        record.week || '', Number(record.average) || 0
      ]);
      (record.answers || []).forEach(answer => {
        answerRows.push([
          id, record.submittedAt, record.name, record.period || '',
          record.week || '', answer.question || '', answer.type || '',
          answer.answer == null ? '' : String(answer.answer)
        ]);
      });
      existingIds.add(id);
    });

    if (newRows.length) {
      sheet.getRange(sheet.getLastRow() + 1, 1, newRows.length, ASSESSMENT_HEADERS.length).setValues(newRows);
      if (answerRows.length) {
        const answerSheet = assessmentAnswerSheet_();
        answerSheet.getRange(answerSheet.getLastRow() + 1, 1, answerRows.length, ANSWER_HEADERS.length).setValues(answerRows);
      }
      SpreadsheetApp.flush();
    }
    const status = 'OK: diterima ' + payload.records.length + ', ditambahkan ' + newRows.length + ', ditolak ' + rejected;
    props.setProperties({
      LAST_POST_AT: new Date().toISOString(),
      LAST_POST_STATUS: status,
      LAST_POST_ADDED: String(newRows.length)
    });
    return output_({ok:true, added:newRows.length, rejected:rejected, total:existingIds.size});
  } catch (err) {
    props.setProperties({
      LAST_POST_AT: new Date().toISOString(),
      LAST_POST_STATUS: 'ERROR: ' + String(err.message || err),
      LAST_POST_ADDED: '0'
    });
    return output_({ok:false, error:String(err.message || err)});
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock();
  }
}

function testConnection() {
  const sheet = assessmentSheet_();
  Logger.log('Koneksi OK. Spreadsheet: ' + ASSESSMENT_SPREADSHEET_ID);
  Logger.log('Sheet: ' + ASSESSMENT_SHEET_NAME + ' | Last row: ' + sheet.getLastRow());
  return 'Koneksi Google Spreadsheet berhasil.';
}
