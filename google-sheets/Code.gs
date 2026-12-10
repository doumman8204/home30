const SPREADSHEET_ID = '1v1ycQBhhOV1KKzRTuKyELmqzC-KzxrZUV8DXAnYG5C4';
const SHEET_NAME = '시트1';
const HEADERS = [
  '접수번호', '접수 시각 (한국시간)', '성명', '전화번호', '이메일', '거주지역',
  '아파트명', '공사 희망 시작일', '관심 프로그램', '말레이시아 체류 방식', '궁금한 사항', '개인정보 이용 동의'
];

function doPost(e) {
  try {
    const expected = PropertiesService.getScriptProperties().getProperty('HANDAL_SHEETS_SECRET');
    const { key, row } = JSON.parse(e.postData.contents);
    if (!expected || key !== expected || !Array.isArray(row) || row.length !== HEADERS.length ||
        row.some(value => typeof value !== 'string' || value.length > 2000) ||
        !/^[0-9a-f-]{36}$/.test(row[0])) return jsonResult({ ok: false });

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_NAME);
      const last = sheet.getLastRow();
      const header = sheet.getRange(1, 1, 1, HEADERS.length);
      if (last === 0) header.setValues([HEADERS]);
      else if (header.getDisplayValues()[0].some((value, i) => value !== HEADERS[i])) {
        return jsonResult({ ok: false });
      }
      if (last > 1 && sheet.getRange(2, 1, last - 1, 1).createTextFinder(row[0]).matchEntireCell(true).findNext()) {
        return jsonResult({ ok: true });
      }
      const targetRow = Math.max(2, last + 1);
      if (targetRow > sheet.getMaxRows()) sheet.insertRowAfter(sheet.getMaxRows());
      const target = sheet.getRange(targetRow, 1, 1, HEADERS.length);
      target.setNumberFormat('@');
      target.setValues([row.map(value => value === '' ? '' : "'" + value)]);
      SpreadsheetApp.flush();
      return jsonResult({ ok: true });
    } finally {
      lock.releaseLock();
    }
  } catch {
    return jsonResult({ ok: false });
  }
}

function jsonResult(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
