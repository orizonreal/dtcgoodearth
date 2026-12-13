const LEAD_COLUMNS = [
  'name', 'phone', 'email', 'unit', 'timeframe', 'visit_day', 'visit_time',
  'requested_item', 'form_id', 'page_url', 'utm_source', 'utm_medium',
  'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid', 'website'
];
const LEADS_SPREADSHEET_ID = '1UDtBlPjCvdMm5JJfqITlalzPvU_I1O3-Y2ICdYbDv-4';
const LEADS_SHEET_NAME = 'DTC Good Earth Leads';

function doPost(e) {
  const reply = (body) => ContentService.createTextOutput(JSON.stringify(body))
    .setMimeType(ContentService.MimeType.JSON);
  const data = e && e.postData && e.postData.contents;
  if (!data || data.length > 16000) return reply({ok: false});

  let lead;
  try {
    lead = JSON.parse(data);
  } catch (error) {
    return reply({ok: false});
  }
  if (!lead || lead.website !== '' || typeof lead.name !== 'string' ||
      lead.name.trim().length < 2 || !/^\+91[6-9]\d{9}$/.test(lead.phone) ||
      !['2 BHK', '3 BHK'].includes(lead.unit)) return reply({ok: false});

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return reply({ok: false});
  try {
    const spreadsheet = SpreadsheetApp.openById(LEADS_SPREADSHEET_ID);
    const sheet = spreadsheet.getSheetByName(LEADS_SHEET_NAME) || spreadsheet.insertSheet(LEADS_SHEET_NAME);
    if (sheet.getLastRow() === 0) sheet.appendRow(LEAD_COLUMNS);
    const cell = (key) => {
      const value = typeof lead[key] === 'string' ? lead[key].trim().slice(0, 2000) : '';
      return key === 'phone' || /^[=+@-]/.test(value) ? "'" + value : value;
    };
    sheet.appendRow(LEAD_COLUMNS.map(cell));
    SpreadsheetApp.flush();
    return reply({ok: true});
  } catch (error) {
    console.error('Lead write failed.', error);
    return reply({ok: false});
  } finally {
    lock.releaseLock();
  }
}
