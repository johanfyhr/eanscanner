const CSV_URL = new URL("products.csv", window.location.href).toString();
const CACHE_KEY = "ean-lookup-products-v1";
const video = document.getElementById("video");
const videoWrap = document.getElementById("videoWrap");
const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const refreshBtn = document.getElementById("refreshBtn");
const lookupBtn = document.getElementById("lookupBtn");
const eanInput = document.getElementById("eanInput");
let products = new Map();
let reader = null;
let controls = null;
let lastScanned = "";
let lastScanAt = 0;

function parseCSV(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i], next = text[i + 1];
    if (ch === '"' && quoted && next === '"') { cell += '"'; i++; }
    else if (ch === '"') quoted = !quoted;
    else if (ch === "," && !quoted) { row.push(cell); cell = ""; }
    else if ((ch === "\n" || ch === "\r") && !quoted) {
      if (ch === "\r" && next === "\n") i++;
      row.push(cell); if (row.some(v => v.trim() !== "")) rows.push(row);
      row = []; cell = "";
    } else cell += ch;
  }
  row.push(cell); if (row.some(v => v.trim() !== "")) rows.push(row);
  return rows;
}
function normalizeEAN(value) { return String(value || "").replace(/\D/g, ""); }
function showResult(ean) {
  const item = products.get(normalizeEAN(ean));
  const content = document.getElementById("resultContent");
  const badge = document.getElementById("resultBadge");
  const title = document.getElementById("resultTitle");
  if (!normalizeEAN(ean)) return;
  if (item) {
    title.textContent = "Produkt hittad";
    badge.textContent = "Matchning";
    badge.className = "result-badge good";
    content.innerHTML = `<div class="sku-label">SKU-ID</div><div class="sku-value"></div><div class="product-name"></div><div class="ean-value"></div>`;
    content.querySelector(".sku-value").textContent = item.sku;
    content.querySelector(".product-name").textContent = item.name;
    content.querySelector(".ean-value").textContent = "EAN: " + normalizeEAN(ean);
  } else {
    title.textContent = "Ingen matchning";
    badge.textContent = "Ej hittad";
    badge.className = "result-badge bad";
    content.innerHTML = `<div class="empty-icon">?</div><p></p><p>Kontrollera EAN-koden eller uppdatera CSV-filen.</p>`;
    content.querySelector("p").textContent = "EAN " + normalizeEAN(ean) + " finns inte i registret.";
  }
}
function setStatus(text) { document.getElementById("connection").textContent = text; }
function updateCounts() {
  document.getElementById("productCount").textContent = products.size.toLocaleString("sv-SE");
}
function setLoadedMessage(message, good = true) {
  document.getElementById("loadMessage").textContent = message;
  const badge = document.getElementById("dataStatus");
  badge.textContent = good ? "Inläst" : "Fel";
  badge.className = "result-badge " + (good ? "good" : "bad");
}
function loadCSV(text) {
  const rows = parseCSV(text);
  if (rows.length < 2) throw new Error("CSV-filen saknar produktrader.");
  const headers = rows[0].map(h => h.trim().replace(/^\uFEFF/, "").toLowerCase());
  const eanIndex = headers.indexOf("ean");
  const skuIndex = headers.indexOf("sku");
  const nameIndex = headers.indexOf("name") >= 0 ? headers.indexOf("name") : headers.indexOf("product_name");
  if (eanIndex < 0 || skuIndex < 0 || nameIndex < 0) {
    throw new Error("Kolumnrubriker måste vara ean,sku,name (eller product_name).");
  }
  const next = new Map();
  rows.slice(1).forEach(row => {
    const ean = normalizeEAN(row[eanIndex]);
    if (ean) next.set(ean, { sku: (row[skuIndex] || "").trim(), name: (row[nameIndex] || "").trim() });
  });
  if (!next.size) throw new Error("Inga giltiga EAN-koder hittades.");
  products = next;
  localStorage.setItem(CACHE_KEY, text);
  updateCounts();
}
async function refreshCSV() {
  refreshBtn.disabled = true;
  refreshBtn.textContent = "Hämtar CSV …";
  try {
    const response = await fetch(CSV_URL + (CSV_URL.includes("?") ? "&" : "?") + "v=" + Date.now(), { cache: "no-store" });
    if (!response.ok) throw new Error("Kunde inte hämta products.csv (HTTP " + response.status + ").");
    const text = await response.text();
    loadCSV(text);
    const now = new Date();
    document.getElementById("lastUpdated").textContent = now.toLocaleTimeString("sv-SE", {hour:"2-digit", minute:"2-digit"});
    setLoadedMessage("CSV uppdaterad från GitHub " + now.toLocaleString("sv-SE") + ".");
    setStatus("Redo");
  } catch (error) {
    setLoadedMessage(error.message, false);
    setStatus("Offline/fel");
    if (!products.size) loadCached();
  } finally {
    refreshBtn.disabled = false;
    refreshBtn.textContent = "↻ Uppdatera CSV från GitHub";
  }
}
function loadCached() {
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (!cached) return false;
    loadCSV(cached);
    document.getElementById("lastUpdated").textContent = "Lokalt";
    setLoadedMessage("Visar senast sparade CSV. Tryck på uppdatera för att hämta senaste versionen.");
    return true;
  } catch (_) { return false; }
}
async function startScanner() {
  if (!window.ZXingBrowser) {
    setLoadedMessage("Skanningsbiblioteket kunde inte laddas. Kontrollera internetanslutningen.", false);
    return;
  }
  try {
    reader = new ZXingBrowser.BrowserMultiFormatReader();
    const devices = await ZXingBrowser.BrowserCodeReader.listVideoInputDevices();
    const preferred = devices.find(d => /back|rear|environment/i.test(d.label)) || devices[devices.length - 1];
    if (!preferred) throw new Error("Ingen kamera hittades.");
    videoWrap.classList.add("active");
    controls = await reader.decodeFromVideoDevice(preferred.deviceId, video, (result, err) => {
      if (result) {
        const code = result.getText();
        const now = Date.now();
        if (code !== lastScanned || now - lastScanAt > 1800) {
          lastScanned = code; lastScanAt = now;
          eanInput.value = normalizeEAN(code);
          showResult(code);
        }
      }
    });
    startBtn.disabled = true;
    stopBtn.disabled = false;
    setStatus("Skannar");
  } catch (error) {
    stopScanner();
    setLoadedMessage(error.message || "Kunde inte starta kameran. Kontrollera kameraåtkomst och HTTPS.", false);
  }
}
function stopScanner() {
  if (controls) { controls.stop(); controls = null; }
  if (reader) { reader = null; }
  if (video.srcObject) video.srcObject.getTracks().forEach(track => track.stop());
  video.srcObject = null;
  videoWrap.classList.remove("active");
  startBtn.disabled = false;
  stopBtn.disabled = true;
  setStatus("Redo");
}
startBtn.addEventListener("click", startScanner);
stopBtn.addEventListener("click", stopScanner);
refreshBtn.addEventListener("click", refreshCSV);
lookupBtn.addEventListener("click", () => showResult(eanInput.value));
eanInput.addEventListener("keydown", event => { if (event.key === "Enter") showResult(eanInput.value); });
window.addEventListener("pagehide", stopScanner);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("service-worker.js").catch(() => {}));
}
if (!loadCached()) refreshCSV();
