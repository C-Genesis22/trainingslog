// Datenbestand im Arbeitsspeicher. Jede Änderung geht sofort auch in die Datenbank.

import * as db from './db.js';
import {
  dauerVon, dauerZwischen, FREI_NAME, gleicherName, mitUhr, sauberBeschreibung, sauberName, tagVon, vorbelegung,
} from './logik.js';

const STANDARD = { schrittweite: 2.5, letzterExport: null };

const bestand = { uebungen: new Map(), plaene: new Map(), trainingstage: new Map(), saetze: new Map() };
export const einstellungen = { ...STANDARD };

let beiFehler = () => {};
let beiFremdaenderung = () => {};
let schutzAngefragt = false;

// Zweites offenes Fenster (nur am PC denkbar) über Änderungen informieren.
const kanal = 'BroadcastChannel' in globalThis ? new BroadcastChannel('trainingslog') : null;

export async function starte({ fehler, fremdaenderung }) {
  beiFehler = fehler;
  beiFremdaenderung = fremdaenderung;
  await lade();
  if (kanal) {
    kanal.onmessage = () => lade().then(() => beiFremdaenderung(), beiFehler);
  }
}

async function lade() {
  const roh = await db.ladeAlles();
  for (const name of db.SPEICHER) bestand[name] = new Map(roh[name].map((x) => [x.id, x]));
  const { id: _, ...gespeichert } = roh.einstellungen[0] ?? {};
  Object.assign(einstellungen, STANDARD, gespeichert);
}

/** Wirkt sofort im Arbeitsspeicher; das Ergebnis sagt, ob die Datenbank gefolgt ist. */
async function schreibe(ops) {
  for (const o of ops) {
    if (o.speicher === 'einstellungen') continue;
    if (o.setze) bestand[o.speicher].set(o.setze.id, o.setze);
    else bestand[o.speicher].delete(o.loesche);
  }
  try {
    await db.schreibe(ops);
    kanal?.postMessage('geaendert');
    return true;
  } catch (e) {
    beiFehler(e);
    return false;
  }
}

function neueId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** Das System bitten, den Speicher nicht von sich aus zu leeren. */
export async function bitteUmSchutz() {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

function ersteDaten() {
  if (schutzAngefragt) return;
  schutzAngefragt = true;
  bitteUmSchutz();
}

/* ---------- Lesen ---------- */

export function daten() {
  return {
    uebungen: [...bestand.uebungen.values()],
    plaene: [...bestand.plaene.values()],
    trainingstage: [...bestand.trainingstage.values()],
    saetze: [...bestand.saetze.values()],
  };
}

const nachName = (a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base', numeric: true });

export const uebung = (id) => bestand.uebungen.get(id);
export const plan = (id) => bestand.plaene.get(id);
export const trainingstag = (id) => bestand.trainingstage.get(id);
export const aktiveUebungen = () => [...bestand.uebungen.values()].filter((u) => !u.archiviert).sort(nachName);
export const planListe = () => [...bestand.plaene.values()].sort(nachName);
export const laufendesTraining = () => [...bestand.trainingstage.values()].find((t) => t.ende === null) ?? null;
export const planUebungen = (p) => p.uebungIds.map(uebung).filter((u) => u && !u.archiviert);
export const uebungMitName = (name, ausserId = null) =>
  [...bestand.uebungen.values()]
    .filter((u) => u.id !== ausserId && gleicherName(u.name, name))
    .sort((a, b) => a.archiviert - b.archiviert)[0] ?? null;

export function saetzeVon(tagId) {
  return [...bestand.saetze.values()].filter((s) => s.trainingstagId === tagId).sort((a, b) => a.nr - b.nr);
}

/** Übungen eines Trainingstags in ihrer Reihenfolge, je mit ihren Sätzen. */
export function uebungenVonTag(tag) {
  const gruppen = new Map((tag.uebungIds ?? []).map((id) => [id, []]));
  for (const s of saetzeVon(tag.id)) {
    if (!gruppen.has(s.uebungId)) gruppen.set(s.uebungId, []);
    gruppen.get(s.uebungId).push(s);
  }
  return [...gruppen].filter(([, saetze]) => saetze.length).map(([id, saetze]) => ({ uebung: uebung(id), saetze }));
}

/* ---------- Übungen ---------- */

/** Ohne "beschreibung" bleibt eine vorhandene stehen. */
export function speichereUebung({ id = null, name, bild, beschreibung }) {
  const alt = id ? uebung(id) : null;
  const neu = {
    id: alt?.id ?? neueId(),
    name: sauberName(name),
    beschreibung: sauberBeschreibung(beschreibung ?? alt?.beschreibung),
    bild,
    archiviert: alt?.archiviert ?? false,
    angelegtAm: alt?.angelegtAm ?? Date.now(),
  };
  schreibe([{ speicher: 'uebungen', setze: neu }]);
  ersteDaten();
  return neu;
}

export function stelleWiederHer(u) {
  const neu = { ...u, archiviert: false };
  schreibe([{ speicher: 'uebungen', setze: neu }]);
  return neu;
}

export const hatSaetze = (uebungId) => [...bestand.saetze.values()].some((s) => s.uebungId === uebungId);

/** Mit Historie nur archivieren, sonst wirklich löschen und aus den Plänen nehmen. */
export function entferneUebung(u) {
  if (hatSaetze(u.id)) return schreibe([{ speicher: 'uebungen', setze: { ...u, archiviert: true } }]);
  const ops = [{ speicher: 'uebungen', loesche: u.id }];
  for (const p of bestand.plaene.values()) {
    if (p.uebungIds.includes(u.id)) {
      ops.push({ speicher: 'plaene', setze: { ...p, uebungIds: p.uebungIds.filter((x) => x !== u.id) } });
    }
  }
  return schreibe(ops);
}

const BEISPIELE = [
  'Bankdrücken', 'Schrägbankdrücken', 'Butterfly', 'Liegestütze', 'Dips', 'Schulterdrücken', 'Seitheben',
  'Face Pulls', 'Trizepsdrücken am Kabel', 'Latzug', 'Klimmzüge', 'Langhantelrudern', 'Kabelrudern',
  'Bizepscurls', 'Hammercurls', 'Kreuzheben', 'Rumänisches Kreuzheben', 'Kniebeuge', 'Beinpresse',
  'Ausfallschritte', 'Beinstrecker', 'Beinbeuger', 'Hip Thrust', 'Wadenheben',
];

export async function ladeBeispiele() {
  const fehlend = BEISPIELE.filter((name) => !uebungMitName(name));
  if (fehlend.length) {
    const jetzt = Date.now();
    const gut = await schreibe(
      fehlend.map((name) => ({
        speicher: 'uebungen',
        setze: { id: neueId(), name, beschreibung: '', bild: null, archiviert: false, angelegtAm: jetzt },
      })),
    );
    if (!gut) return null;
    ersteDaten();
  }
  return fehlend.length;
}

/* ---------- Pläne ---------- */

export function speicherePlan({ id = null, name, uebungIds }) {
  const alt = id ? plan(id) : null;
  const neu = {
    id: alt?.id ?? neueId(),
    name: name === undefined ? alt.name : sauberName(name),
    uebungIds: uebungIds ?? alt?.uebungIds ?? [],
    angelegtAm: alt?.angelegtAm ?? Date.now(),
  };
  schreibe([{ speicher: 'plaene', setze: neu }]);
  ersteDaten();
  return neu;
}

export const loeschePlan = (id) => schreibe([{ speicher: 'plaene', loesche: id }]);

/* ---------- Training ---------- */

function zeilenFuer(tag, uebungId) {
  const werte = vorbelegung(daten(), { planId: tag.planId, uebungId, bisDatum: tag.datum });
  return werte.map((w, i) => ({
    speicher: 'saetze',
    setze: { id: neueId(), trainingstagId: tag.id, uebungId, nr: i + 1, ...w, erledigt: false },
  }));
}

export function starteTraining(p, datum = tagVon()) {
  if (laufendesTraining()) return;
  const uebungIds = p ? planUebungen(p).map((u) => u.id) : [];
  const tag = {
    id: neueId(),
    datum,
    planId: p?.id ?? null,
    planName: p?.name ?? FREI_NAME,
    beginn: Date.now(),
    ende: null,
    uebungIds, // Reihenfolge der Karten; der Plan darf sich später ändern
  };
  schreibe([{ speicher: 'trainingstage', setze: tag }, ...uebungIds.flatMap((id) => zeilenFuer(tag, id))]);
  ersteDaten();
}

export function nimmUebungDazu(tag, uebungId) {
  if (saetzeVon(tag.id).some((s) => s.uebungId === uebungId)) return;
  const uebungIds = [...(tag.uebungIds ?? []).filter((id) => id !== uebungId), uebungId];
  schreibe([{ speicher: 'trainingstage', setze: { ...tag, uebungIds } }, ...zeilenFuer(tag, uebungId)]);
}

export function aendereSatz(satz, werte) {
  const neu = { ...bestand.saetze.get(satz.id), ...werte };
  schreibe([{ speicher: 'saetze', setze: neu }]);
  return neu;
}

export function neuerSatz(tagId, uebungId, erledigt = false) {
  const letzter = saetzeVon(tagId).filter((s) => s.uebungId === uebungId).at(-1);
  schreibe([{
    speicher: 'saetze',
    setze: {
      id: neueId(), trainingstagId: tagId, uebungId, nr: (letzter?.nr ?? 0) + 1,
      gewicht: letzter?.gewicht ?? null, wdh: letzter?.wdh ?? null, erledigt,
    },
  }]);
}

/** Satz löschen und die übrigen Sätze der Übung lückenlos neu nummerieren. */
export function loescheSatz(satz) {
  const rest = saetzeVon(satz.trainingstagId).filter((s) => s.uebungId === satz.uebungId && s.id !== satz.id);
  schreibe([
    { speicher: 'saetze', loesche: satz.id },
    ...rest.flatMap((s, i) => (s.nr === i + 1 ? [] : [{ speicher: 'saetze', setze: { ...s, nr: i + 1 } }])),
  ]);
}

/** Nicht abgehakte Zeilen verfallen, die übrigen werden je Übung neu nummeriert. */
export function beendeTraining(tag) {
  const ende = Date.now();
  const dauer = mitUhr(tag) ? dauerZwischen(tag.beginn, ende) : null;
  const ops = [{ speicher: 'trainingstage', setze: { ...tag, ende, dauer } }];
  const nummer = new Map();
  for (const s of saetzeVon(tag.id)) {
    if (!s.erledigt) {
      ops.push({ speicher: 'saetze', loesche: s.id });
      continue;
    }
    const nr = (nummer.get(s.uebungId) ?? 0) + 1;
    nummer.set(s.uebungId, nr);
    if (s.nr !== nr) ops.push({ speicher: 'saetze', setze: { ...s, nr } });
  }
  return schreibe(ops);
}

/** Hält die Dauer dabei fest: Bei Einträgen aus 1.0.0 wird sie sonst aus dem Datum abgeleitet. */
export function aendereDatum(tag, datum) {
  const aktuell = trainingstag(tag.id);
  return schreibe([{ speicher: 'trainingstage', setze: { ...aktuell, datum, dauer: dauerVon(aktuell) } }]);
}

/** Dauer in Sekunden oder null. */
export const aendereDauer = (tag, dauer) =>
  schreibe([{ speicher: 'trainingstage', setze: { ...trainingstag(tag.id), dauer } }]);

export function loescheTag(tag) {
  return schreibe([
    { speicher: 'trainingstage', loesche: tag.id },
    ...saetzeVon(tag.id).map((s) => ({ speicher: 'saetze', loesche: s.id })),
  ]);
}

/* ---------- Einstellungen und Gesamtbestand ---------- */

export function setzeEinstellung(werte) {
  Object.assign(einstellungen, werte);
  return schreibe([{ speicher: 'einstellungen', setze: { id: 'app', ...einstellungen } }]);
}

/** Wirft bei einem Fehler; dann ist der alte Bestand unverändert. */
export async function ersetzeAlles(neu, neueEinstellungen) {
  await db.ersetzeAlles(neu, neueEinstellungen);
  await lade();
  kanal?.postMessage('geaendert');
  if (neu.uebungen.length) ersteDaten();
}

export const loescheAlles = () =>
  ersetzeAlles({ uebungen: [], plaene: [], trainingstage: [], saetze: [] }, STANDARD);
