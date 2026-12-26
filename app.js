
  const $ = id => document.getElementById(id);
const products = new Map();
let scanner = null;

// Kolumnrubriker som känns igen (jämförs utan mellanslag, - och _)
const COLUMNS = {
  ean: ['ean', 'eankod', 'eancode', 'ean13', 'streckkod', 'gtin', 'barcode'],
  sku: ['sku', 'skuid', 'artikelnummer', 'artnr', 'artikelnr'],
  text: ['varutext', 'benämning', 'artikeltext', 'beskrivning', 'namn', 'text']
};

// Ledande nollor tas bort så att UPC (12 siffror) matchar EAN-13
const normalize = value => value.replace(/\D/g, '').replace(/^0+/, '');

function parseCSV(text) {
  const first = text.split(/\r?\n/)[0];
  const sep = [';', '\t', ','].find(s => first.includes(s)) || ';';
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === sep) { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

async function load() {
  const response = await fetch('sku.csv', { cache: 'no-store' });
  if (!response.ok) throw new Error('Filen sku.csv hittades inte.');
  const bytes = await response.arrayBuffer();
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { text = new TextDecoder('windows-1252').decode(bytes); } // vanlig Excel-CSV

  const [header = [], ...rows] = parseCSV(text.replace(/^\uFEFF/, ''));
  const names = header.map(h => h.toLowerCase().replace(/[\s_-]/g, ''));
  const col = key => names.findIndex(n => COLUMNS[key].includes(n));
  const e = col('ean'), s = col('sku'), t = col('text');
  if (e < 0 || s < 0 || t < 0) throw new Error('sku.csv måste ha rubrikerna EAN, SKU och Varutext.');

  let damaged = 0;
  for (const r of rows) {
    const raw = (r[e] || '').trim();
    if (/\d[.,]?\d*e\+\d+/i.test(raw)) { damaged++; continue; }
    const key = normalize(raw);
    if (!key) continue;
    if (!products.has(key)) products.set(key, []);
    products.get(key).push({ sku: (r[s] || '').trim(), text: (r[t] || '').trim() });
  }
  $('status').textContent = `${products.size} EAN-koder inlästa` +
    (damaged ? `. ${damaged} rader är förstörda av Excel (t.ex. 7,3E+12).` : '');
  $('scan').disabled = false;
}

function card(title, lines, error) {
  const div = document.createElement('div');
  div.className = error ? 'label error' : 'label';
  ['strong', 'p', 'small'].forEach((tag, i) => {
    const el = document.createElement(tag);
    el.textContent = lines[i] === undefined ? '' : i === 0 ? title + lines[i] : lines[i];
    div.append(el);
  });
  return div;
}

function lookup(code) {
  if (!products.size) return;
  const hits = products.get(normalize(code));
  $('result').replaceChildren(...(hits
    ? hits.map(h => card('', [h.sku, h.text, 'EAN ' + code]))
    : [card('', ['Ingen träff', 'Koden finns inte i sku.csv.', 'EAN ' + code], true)]));
  navigator.vibrate?.(100);
}

async function stop() {
  if (!scanner) return;
  const active = scanner;
  scanner = null;
  await active.stop();
  active.clear();
  $('scan').textContent = 'Skanna streckkod';
}

async function start() {
  if (scanner) return stop();
  $('scan').disabled = true;
  $('result').replaceChildren();
  try {
    const F = Html5QrcodeSupportedFormats;
    const next = new Html5Qrcode('reader', {
      formatsToSupport: [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E], verbose: false
    });
    let done = false;
    await next.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: (w, h) => ({ width: Math.floor(w * 0.9), height: Math.floor(h * 0.5) }) },
      async code => {
        if (done) return;
        done = true;
        await stop();
        lookup(code);
      }
    );
    scanner = next;
    $('scan').textContent = 'Stäng kameran';
  } catch (err) {
    $('result').replaceChildren(card('', ['Ingen kamera', 'Tillåt kameran för sidan i telefonens inställningar och försök igen.', String(err)], true));
  }
  $('scan').disabled = false;
}

$('scan').addEventListener('click', start);
$('manual').addEventListener('submit', event => {
  event.preventDefault();
  stop();
  lookup($('ean').value.trim());
});

load().catch(err => { $('status').textContent = err.message; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
