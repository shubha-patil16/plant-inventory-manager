// MoldTrack – Injection Molding Plant Inventory (prototype, localStorage)
const LOCATIONS = ["Finished Goods Store", "QC Hold", "Assembly / Painting", "Dispatch Dock", "Shipped to OEM"];
const KEY = "moldtrack_v1";
let db;

const $ = s => document.querySelector(s);
const now = () => new Date().toISOString();
const fmt = iso => new Date(iso).toLocaleString();
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
const toast = m => { const t = $("#toast"); t.textContent = m; t.style.display = "block"; setTimeout(() => t.style.display = "none", 2200); };
const partOf = id => db.parts.find(p => p.id === id) || {};

function seed() {
  const parts = [
    ["DP-1001", "Dashboard Upper Panel", "SUV-X1", "PP", "Black", "M-101", 1, 150],
    ["DT-2010", "Door Trim LH", "Sedan-S3", "TPO", "Grey", "M-205", 1, 200],
    ["DT-2011", "Door Trim RH", "Sedan-S3", "TPO", "Grey", "M-206", 1, 200],
    ["CC-3005", "Center Console Base", "SUV-X1", "ABS", "Black", "M-310", 1, 120],
    ["GB-4002", "Glove Box Lid", "Hatch-H2", "PC/ABS", "Beige", "M-402", 2, 180],
    ["PC-5020", "A-Pillar Cover", "SUV-X1", "PP", "Grey", "M-520", 4, 400],
    ["VG-6001", "AC Vent Grille", "Sedan-S3", "ABS", "Black", "M-601", 8, 600],
  ].map((r, i) => ({ id: "P" + (i + 1), pn: r[0], name: r[1], vehicle: r[2], material: r[3], color: r[4], mold: r[5], cav: r[6], min: r[7] }));
  db = { parts, lots: [], moves: [], seq: 0 };
  const h = 3600e3, t = Date.now();
  const mk = (pi, qty, rej, m, sh, ago) => produce({ part: parts[pi].id, machine: m, shift: sh, good: qty, reject: rej, rack: "R" + (1 + pi % 6), by: "Operator " + sh }, new Date(t - ago * h).toISOString());
  const L = [mk(0, 320, 6, "IM-01", "A", 30), mk(1, 450, 12, "IM-02", "B", 28), mk(2, 430, 9, "IM-03", "B", 27),
    mk(3, 90, 4, "IM-04", "C", 26), mk(4, 380, 10, "IM-05", "A", 8), mk(5, 900, 15, "IM-06", "A", 6), mk(6, 1500, 30, "IM-07", "B", 3)];
  move(L[0], "Finished Goods Store", "QC Hold", 120, "QC Inspector", new Date(t - 29 * h).toISOString());
  move(L[1], "Finished Goods Store", "Assembly / Painting", 250, "Logistics", new Date(t - 20 * h).toISOString());
  move(L[1], "Assembly / Painting", "Dispatch Dock", 150, "Logistics", new Date(t - 10 * h).toISOString());
  move(L[1], "Dispatch Dock", "Shipped to OEM", 100, "Dispatch", new Date(t - 5 * h).toISOString());
  move(L[2], "Finished Goods Store", "Assembly / Painting", 300, "Logistics", new Date(t - 12 * h).toISOString());
  move(L[5], "Finished Goods Store", "QC Hold", 200, "QC Inspector", new Date(t - 2 * h).toISOString());
  save();
}

function produce(f, ts = now()) {
  db.seq++;
  const d = ts.slice(0, 10).replace(/-/g, "");
  const lot = { id: `L-${d}-${String(db.seq).padStart(3, "0")}`, part: f.part, machine: f.machine, shift: f.shift, good: +f.good, reject: +f.reject || 0, rack: f.rack, ts, stock: { "Finished Goods Store": +f.good }, since: { "Finished Goods Store": ts } };
  db.lots.push(lot);
  db.moves.push({ ts, lot: lot.id, part: f.part, type: "PRODUCED", from: f.machine, to: `Finished Goods Store (${f.rack})`, qty: +f.good, by: f.by });
  return lot.id;
}

function move(lotId, from, to, qty, by, ts = now()) {
  const lot = db.lots.find(l => l.id === lotId);
  qty = +qty;
  if (!lot || (lot.stock[from] || 0) < qty) throw new Error(`Only ${lot ? lot.stock[from] || 0 : 0} available at ${from}`);
  lot.stock[from] -= qty;
  if (!lot.stock[from]) { delete lot.stock[from]; delete lot.since[from]; }
  lot.stock[to] = (lot.stock[to] || 0) + qty;
  lot.since[to] = lot.since[to] || ts;
  db.moves.push({ ts, lot: lotId, part: lot.part, type: "TRANSFER", from, to, qty, by });
}

// ---------- aggregates ----------
const onHand = (filterFn = () => true) => {
  let s = 0; db.lots.forEach(l => Object.entries(l.stock).forEach(([loc, q]) => { if (loc !== "Shipped to OEM" && filterFn(l, loc)) s += q; })); return s;
};
const partStock = pid => onHand(l => l.part === pid);

// ---------- render ----------
function renderDashboard() {
  const today = new Date().toDateString();
  const prodToday = db.moves.filter(m => m.type === "PRODUCED" && new Date(m.ts).toDateString() === today).reduce((a, m) => a + m.qty, 0);
  const transit = onHand((l, loc) => loc === "Assembly / Painting" || loc === "Dispatch Dock");
  const low = db.parts.filter(p => partStock(p.id) < p.min);
  const shipped = db.lots.reduce((a, l) => a + (l.stock["Shipped to OEM"] || 0), 0);
  $("#kpis").innerHTML = [
    ["Total Parts In Plant", onHand(), "acc"], ["At Next Stop / Dispatch", transit, ""],
    ["Produced Today", prodToday, "ok"], ["Low-Stock Parts", low.length, low.length ? "warn" : "ok"], ["Shipped to OEM", shipped, ""]
  ].map(([l, v, c]) => `<div class="kpi ${c}"><div class="v">${v.toLocaleString()}</div><div class="l">${l}</div></div>`).join("");

  $("#locFlow").innerHTML = LOCATIONS.map(loc => {
    const q = db.lots.reduce((a, l) => a + (l.stock[loc] || 0), 0);
    return `<div class="loc"><div class="q">${q.toLocaleString()}</div><div class="n">${loc}</div></div>`;
  }).join("");

  const alerts = [];
  low.forEach(p => alerts.push(`<li><b>Low stock:</b> ${p.pn} ${p.name} — ${partStock(p.id)} / min ${p.min}</li>`));
  db.lots.forEach(l => { const s = l.since["QC Hold"]; if (s && Date.now() - new Date(s) > 24 * 3600e3) alerts.push(`<li><b>QC Hold &gt;24h:</b> ${l.id} (${partOf(l.part).pn}) — ${l.stock["QC Hold"]} pcs</li>`); });
  $("#alerts").innerHTML = alerts.join("") || `<li class="ok">All good — no alerts.</li>`;

  const rows = [];
  db.lots.forEach(l => Object.entries(l.stock).forEach(([loc, q]) => { const p = partOf(l.part); rows.push(`<tr><td>${l.id}</td><td>${p.pn}</td><td>${p.name}</td><td>${p.vehicle}</td><td>${loc}${loc === "Finished Goods Store" ? " · " + l.rack : ""}</td><td><b>${q}</b></td><td>${fmt(l.since[loc])}</td></tr>`); }));
  $("#stockTable").innerHTML = `<tr><th>Lot</th><th>Part No.</th><th>Part</th><th>Vehicle</th><th>Location</th><th>Qty</th><th>Since</th></tr>` + rows.join("");
}

function renderProduction() {
  $("#prodForm [name=part]").innerHTML = db.parts.map(p => `<option value="${p.id}">${p.pn} – ${p.name}</option>`).join("");
  $("#prodTable").innerHTML = `<tr><th>Lot</th><th>Part</th><th>Machine</th><th>Shift</th><th>Good</th><th>Reject</th><th>Scrap %</th><th>Time</th></tr>` +
    db.lots.slice().reverse().map(l => { const p = partOf(l.part); const sc = ((l.reject / (l.good + l.reject)) * 100).toFixed(1);
      return `<tr><td>${l.id}</td><td>${p.pn} ${p.name}</td><td>${l.machine}</td><td>${l.shift}</td><td>${l.good}</td><td>${l.reject}</td><td>${sc}%</td><td>${fmt(l.ts)}</td></tr>`; }).join("");
}

function renderTransfer() {
  const opts = [];
  db.lots.forEach(l => Object.entries(l.stock).forEach(([loc, q]) => { if (loc !== "Shipped to OEM") opts.push(`<option value="${l.id}|${loc}">${l.id} · ${partOf(l.part).pn} @ ${loc} (${q})</option>`); }));
  $("#xferForm [name=key]").innerHTML = opts.join("");
  updateToOptions();
  $("#flowline").innerHTML = ["Molding Machine", ...LOCATIONS].map(s => `<span class="step">${s}</span>`).join('<span class="arr">➜</span>');
}
function updateToOptions() {
  const v = $("#xferForm [name=key]").value; if (!v) { $("#xferForm [name=to]").innerHTML = ""; return; }
  const [lotId, from] = v.split("|"); const q = db.lots.find(l => l.id === lotId).stock[from];
  const idx = LOCATIONS.indexOf(from);
  $("#xferForm [name=to]").innerHTML = LOCATIONS.filter(l => l !== from).map(l => `<option ${LOCATIONS.indexOf(l) === idx + 1 ? "selected" : ""}>${l}</option>`).join("");
  $("#xferForm [name=qty]").max = q; $("#xferForm [name=qty]").value = q;
}

function renderParts() {
  $("#partsTable").innerHTML = `<tr><th>Part No.</th><th>Name</th><th>Vehicle</th><th>Material</th><th>Color</th><th>Mold</th><th>Cav</th><th>Min</th><th>On Hand</th><th>Status</th><th></th></tr>` +
    db.parts.map(p => { const s = partStock(p.id);
      return `<tr><td>${p.pn}</td><td>${p.name}</td><td>${p.vehicle}</td><td>${p.material}</td><td>${p.color}</td><td>${p.mold}</td><td>${p.cav}</td><td>${p.min}</td><td><b>${s}</b></td>
      <td><span class="badge ${s < p.min ? "b-low" : "b-ok"}">${s < p.min ? "LOW" : "OK"}</span></td>
      <td><button class="ghost sm" onclick="editPart('${p.id}')">Edit</button> <button class="ghost sm danger" onclick="delPart('${p.id}')">Del</button></td></tr>`; }).join("");
}
window.editPart = id => { const p = partOf(id), f = $("#partForm"); f.id.value = p.id; ["pn", "name", "vehicle", "material", "color", "mold", "cav", "min"].forEach(k => f[k].value = p[k]); window.scrollTo(0, 0); };
window.delPart = id => { if (db.lots.some(l => l.part === id)) return alert("Part has lots in inventory – cannot delete."); if (confirm("Delete part?")) { db.parts = db.parts.filter(p => p.id !== id); save(); renderAll(); } };

function renderTrace() {
  $("#lotList").innerHTML = db.lots.map(l => `<option value="${l.id}">`).join("");
  const id = $("#traceInput").value.trim(); if (!id) { $("#traceOut").innerHTML = ""; return; }
  const l = db.lots.find(x => x.id.toLowerCase() === id.toLowerCase());
  if (!l) { $("#traceOut").innerHTML = `<p class="msg">Lot not found.</p>`; return; }
  const p = partOf(l.part);
  $("#traceOut").innerHTML = `<p><b>${l.id}</b> — ${p.pn} ${p.name} (${p.vehicle}, ${p.material}, ${p.color}) · Machine ${l.machine} · Shift ${l.shift} · Mold ${p.mold}</p>
    <p>Current: ${Object.entries(l.stock).map(([k, v]) => `<span class="badge">${k}: ${v}</span>`).join(" ")}</p>
    <div class="timeline">${db.moves.filter(m => m.lot === l.id).map(m => `<div><b>${m.type}</b> ${m.qty} pcs: ${m.from} ➜ ${m.to}<br><small>${fmt(m.ts)} · by ${m.by}</small></div>`).join("")}</div>`;
}

function logRows() {
  const f = $("#logFilter").value.toLowerCase();
  return db.moves.slice().reverse().map(m => ({ Time: fmt(m.ts), Type: m.type, Lot: m.lot, Part: partOf(m.part).pn || "", From: m.from, To: m.to, Qty: m.qty, By: m.by }))
    .filter(r => !f || Object.values(r).join(" ").toLowerCase().includes(f));
}
function renderLog() {
  const rows = logRows();
  $("#logTable").innerHTML = `<tr>${["Time", "Type", "Lot", "Part", "From", "To", "Qty", "By"].map(h => `<th>${h}</th>`).join("")}</tr>` +
    rows.map(r => `<tr>${Object.values(r).map(v => `<td>${v}</td>`).join("")}</tr>`).join("");
}

function renderAll() { renderDashboard(); renderProduction(); renderTransfer(); renderParts(); renderTrace(); renderLog(); }

// ---------- events ----------
$("#nav").addEventListener("click", e => {
  if (!e.target.dataset.view) return;
  document.querySelectorAll("#nav button").forEach(b => b.classList.toggle("active", b === e.target));
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === e.target.dataset.view));
});
$("#prodForm").addEventListener("submit", e => {
  e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
  const id = produce(f); save(); renderAll(); e.target.good.value = ""; toast(`Lot ${id} stored in Finished Goods Store`);
});
$("#xferForm [name=key]").addEventListener("change", updateToOptions);
$("#xferForm").addEventListener("submit", e => {
  e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const [lotId, from] = f.key.split("|");
  try { move(lotId, from, f.to, f.qty, f.by); save(); renderAll(); $("#xferMsg").textContent = ""; toast(`Moved ${f.qty} pcs of ${lotId} → ${f.to}`); }
  catch (err) { $("#xferMsg").textContent = "❌ " + err.message; }
});
$("#partForm").addEventListener("submit", e => {
  e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); f.cav = +f.cav; f.min = +f.min;
  if (f.id) Object.assign(partOf(f.id), f); else { f.id = "P" + Date.now(); db.parts.push(f); }
  save(); e.target.reset(); e.target.id.value = ""; renderAll(); toast("Part saved");
});
$("#traceBtn").addEventListener("click", renderTrace);
$("#traceInput").addEventListener("keydown", e => e.key === "Enter" && renderTrace());
$("#logFilter").addEventListener("input", renderLog);
$("#csvBtn").addEventListener("click", () => {
  const rows = logRows(); if (!rows.length) return;
  const csv = [Object.keys(rows[0]).join(","), ...rows.map(r => Object.values(r).map(v => `"${String(v).replace(/"/g, '""')}"`).join(","))].join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "movement_log.csv"; a.click();
});
$("#resetBtn").addEventListener("click", () => { if (confirm("Reset all data to demo data?")) { seed(); renderAll(); toast("Demo data restored"); } });

// ---------- init ----------
try { db = JSON.parse(localStorage.getItem(KEY)); } catch { db = null; }
if (!db) seed();
renderAll();
