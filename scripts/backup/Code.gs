/**
 * KDA Management System — nightly Google Sheet backup.
 *
 * Bound to a private Google Sheet (Extensions → Apps Script). Each run asks the
 * app for every table (GET /api/backup/export), rewrites one tab per table,
 * adds a line to the "_log" tab and reports the result back to the app.
 *
 * Script Properties (Project Settings → Script Properties):
 *   BACKUP_URL    The app's address, e.g. https://kda-management.vercel.app
 *   BACKUP_TOKEN  The same value as BACKUP_TOKEN in Vercel
 *
 * Setup steps: scripts/backup/README.md
 */

var TIME_ZONE = 'Asia/Seoul';
var LOG_SHEET = '_log';

/** Run by the nightly trigger, or by hand from the editor (“Back up now”). */
function runBackup() {
  var config = getConfig_();
  var started = new Date();
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();

  try {
    var response = UrlFetchApp.fetch(config.url + '/api/backup/export', {
      method: 'get',
      headers: { Authorization: 'Bearer ' + config.token },
      muteHttpExceptions: true,
    });
    var code = response.getResponseCode();
    if (code !== 200) {
      throw new Error('The app answered HTTP ' + code + '. Check BACKUP_URL and BACKUP_TOKEN.');
    }

    var body = JSON.parse(response.getContentText());
    if (!body.ok || !body.tables) {
      throw new Error('The app sent an unexpected answer.');
    }

    var counts = {};
    Object.keys(body.tables).forEach(function (name) {
      var rows = body.tables[name] || [];
      writeTable_(spreadsheet, name, rows);
      counts[name] = rows.length;
    });

    writeLog_(spreadsheet, started, 'success', counts, '');
    report_(config, { status: 'success', tables: counts });
  } catch (error) {
    var message = String((error && error.message) || error).slice(0, 500);
    writeLog_(spreadsheet, started, 'error', {}, message);
    try {
      report_(config, { status: 'error', message: message });
    } catch (ignored) {
      // The app may be the thing that is down; the _log tab still has the error.
    }
    throw error; // Apps Script then emails the project owner about the failure.
  }
}

/** Run once after setup: a daily run at 02:00 Korea time. Safe to run again. */
function installNightlyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'runBackup') ScriptApp.deleteTrigger(trigger);
  });
  ScriptApp.newTrigger('runBackup').timeBased().everyDays(1).atHour(2).inTimezone(TIME_ZONE).create();
  Logger.log('Nightly backup scheduled for 02:00 (%s).', TIME_ZONE);
}

/** Removes the nightly trigger. */
function removeNightlyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'runBackup') ScriptApp.deleteTrigger(trigger);
  });
}

// ---------------------------------------------------------------------------

function getConfig_() {
  var props = PropertiesService.getScriptProperties();
  var url = (props.getProperty('BACKUP_URL') || '').replace(/\/+$/, '');
  var token = props.getProperty('BACKUP_TOKEN') || '';
  if (!/^https:\/\//.test(url)) throw new Error('Set the BACKUP_URL Script Property (must start with https://).');
  if (token.length < 32) throw new Error('Set the BACKUP_TOKEN Script Property.');
  return { url: url, token: token };
}

function writeTable_(spreadsheet, name, rows) {
  var sheet = spreadsheet.getSheetByName(name) || spreadsheet.insertSheet(name);
  sheet.clear();

  if (rows.length === 0) {
    sheet.getRange(1, 1).setValue('(no rows)');
    return;
  }

  // Column order: keys of the first row, then any extra keys seen later.
  var columns = [];
  var seen = {};
  rows.forEach(function (row) {
    Object.keys(row).forEach(function (key) {
      if (!seen[key]) {
        seen[key] = true;
        columns.push(key);
      }
    });
  });

  var values = [columns].concat(
    rows.map(function (row) {
      return columns.map(function (key) {
        return toCell_(row[key]);
      });
    })
  );

  sheet.getRange(1, 1, values.length, columns.length).setValues(values);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, columns.length).setFontWeight('bold');
}

/**
 * Plain value for a cell. Objects become JSON. Text that starts with = + - @
 * (or a tab / carriage return) is prefixed with ' so Sheets never runs it as a formula.
 */
function toCell_(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  var text = typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (/^[=+\-@\t\r]/.test(text)) return "'" + text;
  return text;
}

function writeLog_(spreadsheet, started, status, counts, message) {
  var sheet = spreadsheet.getSheetByName(LOG_SHEET);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(LOG_SHEET, 0);
    sheet.appendRow(['Started (Korea time)', 'Finished (Korea time)', 'Result', 'Rows', 'Tables', 'Message']);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, 6).setFontWeight('bold');
  }
  var total = 0;
  Object.keys(counts).forEach(function (k) {
    total += counts[k];
  });
  var format = 'yyyy-MM-dd HH:mm:ss';
  sheet.appendRow([
    Utilities.formatDate(started, TIME_ZONE, format),
    Utilities.formatDate(new Date(), TIME_ZONE, format),
    status,
    total,
    Object.keys(counts).length,
    toCell_(message),
  ]);
}

function report_(config, payload) {
  UrlFetchApp.fetch(config.url + '/api/backup/report', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + config.token },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
}

/**
 * "Back up now" from Settings → Backup. Deploy this script as a web app
 * (Deploy → New deployment → Web app, Execute as: Me, Who has access: Anyone)
 * and put its address in BACKUP_TRIGGER_URL in Vercel. The app posts
 * {"token": BACKUP_TOKEN}; anything else is refused. Web apps cannot read
 * request headers, so the token travels in the body (over HTTPS).
 */
function doPost(e) {
  var config;
  try {
    config = getConfig_();
  } catch (error) {
    return json_({ ok: false, error: 'not_configured' });
  }
  var body = {};
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (ignored) {
    body = {};
  }
  if (!sameText_(String(body.token || ''), config.token)) {
    return json_({ ok: false, error: 'unauthorized' });
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) {
    return json_({ ok: false, error: 'busy' });
  }
  try {
    runBackup();
    return json_({ ok: true });
  } catch (error) {
    return json_({ ok: false, error: 'failed', message: String((error && error.message) || error).slice(0, 300) });
  } finally {
    lock.releaseLock();
  }
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

/** Compares two strings without stopping at the first difference. */
function sameText_(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
