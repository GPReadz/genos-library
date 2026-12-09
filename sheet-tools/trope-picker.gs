/**
 * Geno's Library — Book tools for the TBR List tab.
 * Adds a "Book tools" menu with "Pick tropes", which opens a checkbox pop-up
 * for the selected row and saves Tropes, HEA/HFN and Burn pace as plain text.
 * Paste this whole file into Extensions → Apps Script (replacing what's there).
 */

const SHEET_NAME = 'TBR List';
const TROPES = [
  'Forced Proximity', 'Bi/Gay Awakening', 'Hurt/Comfort', 'Found Family',
  'Enemies to Lovers', 'Friends to Lovers', 'Age Gap', 'Opposites Attract',
  'Second Chance', 'Forbidden Romance', 'Grumpy/Sunshine', 'Small Town Romance',
  'First Time', 'Secret Romance', 'Size Difference', 'Fake Dating',
  "Best Friend's Brother/Dad", 'Stepbrothers', 'Billionaire Romance', 'Marriage in Crisis'
];
const ENDINGS = ['HEA', 'HFN', 'Cliffhanger', 'No Romance'];
const BURNS = ['Slow Burn', 'Medium Burn', 'Fast Burn', 'No Romance'];

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Book tools')
    .addItem('Pick tropes', 'openTropePicker')
    .addToUi();
}

/** Finds the columns by their header names, so moving columns doesn't break it. */
function cols_(sheet) {
  const head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]
    .map(h => String(h).trim().toLowerCase());
  const find = re => head.findIndex(h => re.test(h)) + 1;
  const c = {
    title: find(/^title$/), author: find(/^author$/),
    tropes: find(/^tropes$/), ending: find(/^hea/), burn: find(/burn/)
  };
  if (!c.title || !c.tropes || !c.ending || !c.burn) {
    throw new Error('Could not find the Title, Tropes, HEA/HFN or Burn columns in row 1.');
  }
  return c;
}

function openTropePicker() {
  const ui = SpreadsheetApp.getUi();
  const sheet = SpreadsheetApp.getActiveSheet();
  if (sheet.getName() !== SHEET_NAME) {
    ui.alert('Open the "' + SHEET_NAME + '" tab and click a book\'s row first.');
    return;
  }
  const row = sheet.getActiveRange().getRow();
  if (row < 2) { ui.alert('Click a cell in a book\'s row first.'); return; }
  const c = cols_(sheet);
  const get = col => col ? String(sheet.getRange(row, col).getDisplayValue()).trim() : '';
  const title = get(c.title);
  if (!title) { ui.alert('That row has no title.'); return; }

  const data = {
    row: row, title: title, author: get(c.author),
    tropes: get(c.tropes).split(',').map(s => s.trim()).filter(Boolean),
    ending: get(c.ending), burn: get(c.burn),
    TROPES: TROPES, ENDINGS: ENDINGS, BURNS: BURNS
  };
  const html = HtmlService.createHtmlOutput(pickerHtml_(data)).setWidth(520).setHeight(620);
  ui.showModalDialog(html, title);
}

/** Called from the pop-up. Checks the row still holds the same book before saving. */
function saveTropes(row, title, tropes, ending, burn) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
  const c = cols_(sheet);
  const now = String(sheet.getRange(row, c.title).getDisplayValue()).trim();
  if (now !== title) throw new Error('The rows moved while the pop-up was open. Close it and try again.');
  sheet.getRange(row, c.tropes).setValue(tropes.join(', '));
  sheet.getRange(row, c.ending).setValue(ending || '');
  sheet.getRange(row, c.burn).setValue(burn || '');
  return true;
}

function pickerHtml_(d) {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const known = new Set(d.TROPES.concat(['No Tropes', 'N/A']));
  const extra = d.tropes.filter(t => !known.has(t)); // keeps anything typed by hand
  const box = t => '<label><input type="checkbox" name="t" value="' + esc(t) + '"' +
    (d.tropes.indexOf(t) >= 0 ? ' checked' : '') + '> ' + esc(t) + '</label>';
  const radio = (name, v, cur) => '<label><input type="radio" name="' + name + '" value="' + esc(v) + '"' +
    (cur === v ? ' checked' : '') + '> ' + esc(v || 'Not set') + '</label>';
  return '<!DOCTYPE html><html><head><base target="_top"><style>' +
    'body{font-family:Arial,sans-serif;font-size:13px;color:#202124;margin:0 4px}' +
    'h3{font-size:12px;color:#5f6368;font-weight:normal;margin:12px 0 6px}' +
    '.grid{display:grid;grid-template-columns:1fr 1fr;gap:4px 16px}' +
    '.two{display:grid;grid-template-columns:1fr 1fr;gap:16px}' +
    'label{display:block;padding:2px 0;cursor:pointer}' +
    '.sub{color:#5f6368;font-size:12px;margin:0}' +
    '.foot{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}' +
    'button{font-size:13px;padding:7px 16px;border-radius:4px;border:1px solid #dadce0;background:#fff;cursor:pointer}' +
    'button.go{background:#1a73e8;color:#fff;border-color:#1a73e8}' +
    '#err{color:#d93025;font-size:12px;margin-right:auto;align-self:center}' +
    '</style></head><body>' +
    '<p class="sub">' + esc(d.author) + ' · row ' + d.row + '</p>' +
    '<h3>Tropes</h3><div class="grid">' + d.TROPES.map(box).join('') + extra.map(box).join('') + '</div>' +
    '<label style="margin-top:6px">' + '<input type="checkbox" id="none"' + (d.tropes.indexOf('No Tropes') >= 0 ? ' checked' : '') + '> No Tropes (nonfiction, memoir…)</label>' +
    '<div class="two"><div><h3>HEA/HFN</h3>' + [''].concat(d.ENDINGS).map(v => radio('e', v, d.ending)).join('') + '</div>' +
    '<div><h3>Burn pace</h3>' + [''].concat(d.BURNS).map(v => radio('b', v, d.burn)).join('') + '</div></div>' +
    '<div class="foot"><span id="err"></span><button onclick="google.script.host.close()">Cancel</button><button class="go" id="save">Save</button></div>' +
    '<script>' +
    'var none=document.getElementById("none");' +
    'none.addEventListener("change",function(){ if(none.checked){ document.querySelectorAll("input[name=t]").forEach(function(x){x.checked=false;}); ["e","b"].forEach(function(n){ var r=document.querySelector("input[name="+n+"][value=\'No Romance\']"); if(r) r.checked=true; }); } });' +
    'document.querySelectorAll("input[name=t]").forEach(function(x){ x.addEventListener("change",function(){ if(x.checked) none.checked=false; }); });' +
    'document.getElementById("save").addEventListener("click",function(){' +
    ' var t=none.checked?["No Tropes"]:Array.prototype.map.call(document.querySelectorAll("input[name=t]:checked"),function(x){return x.value;});' +
    ' var e=(document.querySelector("input[name=e]:checked")||{}).value||""; var b=(document.querySelector("input[name=b]:checked")||{}).value||"";' +
    ' var btn=this; btn.disabled=true; btn.textContent="Saving…";' +
    ' google.script.run.withSuccessHandler(function(){ google.script.host.close(); })' +
    '  .withFailureHandler(function(er){ btn.disabled=false; btn.textContent="Save"; document.getElementById("err").textContent=er.message; })' +
    '  .saveTropes(' + d.row + ',' + JSON.stringify(d.title).replace(/</g, '\\u003c') + ',t,e,b);' +
    '});' +
    '</script></body></html>';
}
