// ── Firebase Setup ────────────────────────────────────────────────────────
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
  getFirestore, collection, getDocs, addDoc, updateDoc, deleteDoc,
  doc, serverTimestamp, query, orderBy
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBurw0imcShM9EXIul5z1grFRRs6frDoQg",
  authDomain: "rezeptebuch-familie.firebaseapp.com",
  projectId: "rezeptebuch-familie",
  storageBucket: "rezeptebuch-familie.firebasestorage.app",
  messagingSenderId: "454824330411",
  appId: "1:454824330411:web:87d34530be53e94a7ce3ee"
};

const firebaseApp = initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp);
const COLLECTION = "rezepte";

// ── State ─────────────────────────────────────────────────────────────────
let alleRezepte = [];
let aktiveKategorie = "";
let suchtext = "";
let editId = null;

// ── DOM Refs ──────────────────────────────────────────────────────────────
const grid         = document.getElementById("rezeptGrid");
const filterTags   = document.getElementById("filterTags");
const sucheInput   = document.getElementById("suche");

const modalDetail  = document.getElementById("modalDetail");
const detailContent= document.getElementById("detailContent");
const btnDetailClose  = document.getElementById("btnDetailClose");
const btnDetailEdit   = document.getElementById("btnDetailEdit");
const btnDetailDelete = document.getElementById("btnDetailDelete");

const modalForm    = document.getElementById("modalForm");
const formTitle    = document.getElementById("formTitle");
const btnFormClose = document.getElementById("btnFormClose");
const btnFormCancel= document.getElementById("btnFormCancel");
const btnFormSave  = document.getElementById("btnFormSave");
const btnNeuesRezept = document.getElementById("btnNeuesRezept");

// Form fields
const fTitel      = document.getElementById("fTitel");
const fKategorie  = document.getElementById("fKategorie");
const fZeit       = document.getElementById("fZeit");
const fPortionen  = document.getElementById("fPortionen");
const fZutaten    = document.getElementById("fZutaten");
const fZubereitung= document.getElementById("fZubereitung");
const fTags       = document.getElementById("fTags");
const fNotiz      = document.getElementById("fNotiz");

// ── Firestore: Laden ─────────────────────────────────────────────────────
async function rezepteLaden() {
  grid.innerHTML = `<div class="loading"><div class="spinner"></div><p>Rezepte werden geladen…</p></div>`;
  try {
    const q = query(collection(db, COLLECTION), orderBy("erstelltAm", "desc"));
    const snap = await getDocs(q);
    alleRezepte = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    kategorienAktualisieren();
    rezepteAnzeigen();
  } catch (e) {
    console.error(e);
    grid.innerHTML = `<div class="leer"><div class="leer-icon">⚠️</div><p>Fehler beim Laden. Bitte Seite neu laden.</p></div>`;
  }
}

// ── Firestore: Speichern ─────────────────────────────────────────────────
async function rezeptSpeichern(daten) {
  if (editId) {
    await updateDoc(doc(db, COLLECTION, editId), { ...daten, geaendertAm: serverTimestamp() });
    toast("✅ Rezept aktualisiert");
  } else {
    await addDoc(collection(db, COLLECTION), { ...daten, erstelltAm: serverTimestamp() });
    toast("✅ Rezept gespeichert");
  }
  await rezepteLaden();
}

// ── Firestore: Löschen ───────────────────────────────────────────────────
async function rezeptLoeschen(id) {
  await deleteDoc(doc(db, COLLECTION, id));
  toast("🗑️ Rezept gelöscht");
  await rezepteLaden();
}

// ── Kategorien ────────────────────────────────────────────────────────────
function kategorienAktualisieren() {
  const kategorien = [...new Set(alleRezepte.map(r => r.kategorie).filter(Boolean))].sort();
  filterTags.innerHTML = `<button class="tag ${aktiveKategorie === "" ? "tag--active" : ""}" data-kategorie="">Alle</button>`;
  kategorien.forEach(k => {
    const btn = document.createElement("button");
    btn.className = `tag ${aktiveKategorie === k ? "tag--active" : ""}`;
    btn.dataset.kategorie = k;
    btn.textContent = k;
    filterTags.appendChild(btn);
  });
}

// ── Anzeige ───────────────────────────────────────────────────────────────
function rezepteAnzeigen() {
  const gefiltert = alleRezepte.filter(r => {
    const passKat = !aktiveKategorie || r.kategorie === aktiveKategorie;
    const passText = !suchtext ||
      r.titel?.toLowerCase().includes(suchtext) ||
      r.kategorie?.toLowerCase().includes(suchtext) ||
      r.tags?.toLowerCase().includes(suchtext) ||
      r.zutaten?.toLowerCase().includes(suchtext);
    return passKat && passText;
  });

  if (gefiltert.length === 0) {
    grid.innerHTML = `<div class="leer"><div class="leer-icon">🍽️</div><p>${alleRezepte.length === 0 ? 'Noch keine Rezepte vorhanden.<br>Lege dein erstes Rezept an!' : 'Keine Rezepte gefunden.'}</p></div>`;
    return;
  }

  grid.innerHTML = "";
  gefiltert.forEach((r, i) => {
    const karte = document.createElement("div");
    karte.className = "karte";
    karte.style.animationDelay = `${i * 40}ms`;
    const tags = r.tags ? r.tags.split(",").map(t => t.trim()).filter(Boolean) : [];
    karte.innerHTML = `
      ${r.kategorie ? `<div class="karte-kategorie">${escHtml(r.kategorie)}</div>` : ""}
      <div class="karte-titel">${escHtml(r.titel || "Ohne Titel")}</div>
      <div class="karte-meta">
        ${r.zeit ? `<span>⏱ ${escHtml(r.zeit)}</span>` : ""}
        ${r.portionen ? `<span>👥 ${escHtml(r.portionen)}</span>` : ""}
      </div>
      ${tags.length ? `<div class="karte-tags">${tags.slice(0,4).map(t => `<span class="karte-tag">${escHtml(t)}</span>`).join("")}</div>` : ""}
    `;
    karte.addEventListener("click", () => detailOeffnen(r));
    grid.appendChild(karte);
  });
}

// ── Detail Modal ──────────────────────────────────────────────────────────
let aktuellesRezept = null;

function detailOeffnen(r) {
  aktuellesRezept = r;
  const tags = r.tags ? r.tags.split(",").map(t => t.trim()).filter(Boolean) : [];
  const zutaten = r.zutaten ? r.zutaten.split("\n").filter(z => z.trim()) : [];

  detailContent.innerHTML = `
    ${r.kategorie ? `<div class="detail-kategorie">${escHtml(r.kategorie)}</div>` : ""}
    <h2 class="detail-titel">${escHtml(r.titel || "Ohne Titel")}</h2>
    <div class="detail-meta">
      ${r.zeit ? `<span>⏱ ${escHtml(r.zeit)}</span>` : ""}
      ${r.portionen ? `<span>👥 ${escHtml(r.portionen)}</span>` : ""}
    </div>
    ${zutaten.length ? `
      <div class="detail-section">
        <h3>Zutaten</h3>
        <ul class="zutaten-liste">
          ${zutaten.map(z => `<li>${escHtml(z)}</li>`).join("")}
        </ul>
      </div>` : ""}
    ${r.zubereitung ? `
      <div class="detail-section">
        <h3>Zubereitung</h3>
        <div class="zubereitung-text">${escHtml(r.zubereitung)}</div>
      </div>` : ""}
    ${tags.length ? `
      <div class="detail-section">
        <h3>Tags</h3>
        <div class="detail-tags">${tags.map(t => `<span class="detail-tag">${escHtml(t)}</span>`).join("")}</div>
      </div>` : ""}
    ${r.notiz ? `
      <div class="detail-section">
        <h3>Notizen & Tipps</h3>
        <div class="notiz-box">${escHtml(r.notiz)}</div>
      </div>` : ""}
  `;
  modalDetail.hidden = false;
  document.body.style.overflow = "hidden";
}

function detailSchliessen() {
  modalDetail.hidden = true;
  aktuellesRezept = null;
  document.body.style.overflow = "";
}

// ── Form Modal ────────────────────────────────────────────────────────────
function formOeffnen(rezept = null) {
  editId = rezept ? rezept.id : null;
  formTitle.textContent = rezept ? "Rezept bearbeiten" : "Neues Rezept";
  fTitel.value       = rezept?.titel       || "";
  fKategorie.value   = rezept?.kategorie   || "";
  fZeit.value        = rezept?.zeit        || "";
  fPortionen.value   = rezept?.portionen   || "";
  fZutaten.value     = rezept?.zutaten     || "";
  fZubereitung.value = rezept?.zubereitung || "";
  fTags.value        = rezept?.tags        || "";
  fNotiz.value       = rezept?.notiz       || "";
  modalForm.hidden   = false;
  document.body.style.overflow = "hidden";
  setTimeout(() => fTitel.focus(), 100);
}

function formSchliessen() {
  modalForm.hidden = true;
  editId = null;
  document.body.style.overflow = "";
}

async function formAbschicken() {
  const titel = fTitel.value.trim();
  const kategorie = fKategorie.value;
  if (!titel) { toast("⚠️ Bitte einen Titel eingeben"); fTitel.focus(); return; }
  if (!kategorie) { toast("⚠️ Bitte eine Kategorie wählen"); fKategorie.focus(); return; }

  btnFormSave.disabled = true;
  btnFormSave.textContent = "Wird gespeichert…";
  try {
    await rezeptSpeichern({
      titel,
      kategorie,
      zeit:        fZeit.value.trim(),
      portionen:   fPortionen.value.trim(),
      zutaten:     fZutaten.value.trim(),
      zubereitung: fZubereitung.value.trim(),
      tags:        fTags.value.trim(),
      notiz:       fNotiz.value.trim(),
    });
    formSchliessen();
  } catch(e) {
    console.error(e);
    toast("❌ Fehler beim Speichern");
  } finally {
    btnFormSave.disabled = false;
    btnFormSave.textContent = "💾 Speichern";
  }
}

// ── Events ────────────────────────────────────────────────────────────────
btnNeuesRezept.addEventListener("click", () => formOeffnen());

btnDetailClose.addEventListener("click", detailSchliessen);
btnDetailEdit.addEventListener("click", () => {
  detailSchliessen();
  formOeffnen(aktuellesRezept);
});
btnDetailDelete.addEventListener("click", async () => {
  if (!aktuellesRezept) return;
  if (confirm(`„${aktuellesRezept.titel}" wirklich löschen?`)) {
    const id = aktuellesRezept.id;
    detailSchliessen();
    await rezeptLoeschen(id);
  }
});

btnFormClose.addEventListener("click", formSchliessen);
btnFormCancel.addEventListener("click", formSchliessen);
btnFormSave.addEventListener("click", formAbschicken);

// Overlay klick schließt Modal
modalDetail.addEventListener("click", e => { if (e.target === modalDetail) detailSchliessen(); });
modalForm.addEventListener("click", e => { if (e.target === modalForm) formSchliessen(); });

// ESC schließt Modals
document.addEventListener("keydown", e => {
  if (e.key === "Escape") {
    if (!modalForm.hidden) formSchliessen();
    else if (!modalDetail.hidden) detailSchliessen();
  }
});

// Filter
filterTags.addEventListener("click", e => {
  const btn = e.target.closest("[data-kategorie]");
  if (!btn) return;
  aktiveKategorie = btn.dataset.kategorie;
  kategorienAktualisieren();
  rezepteAnzeigen();
});

// Suche
sucheInput.addEventListener("input", e => {
  suchtext = e.target.value.trim().toLowerCase();
  rezepteAnzeigen();
});

// ── Toast ─────────────────────────────────────────────────────────────────
function toast(msg, dauer = 2800) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("toast--show");
  setTimeout(() => el.classList.remove("toast--show"), dauer);
}

// ── Helpers ───────────────────────────────────────────────────────────────
function escHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ── Service Worker registrieren ───────────────────────────────────────────
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(console.error);
}

// ── Start ─────────────────────────────────────────────────────────────────
rezepteLaden();
