// Reine Rechenregeln: kein DOM, keine Datenbank. Läuft im Browser und in Node.
//
// "daten" ist überall { uebungen, plaene, trainingstage, saetze } als Listen.
// Kalendertage sind Texte JJJJ-MM-TT. Gerechnet wird damit über Date.UTC aus den
// einzelnen Datumsteilen, so gibt es weder Zeitzonen- noch Sommerzeitfehler.

export const FORMAT = 'trainingslog-sicherung';
export const FORMAT_VERSION = 1;
export const SCHRITTWEITEN = [0.5, 1, 2.5, 5];
export const MAX_GEWICHT = 1000;
export const MAX_WDH = 999;
export const MAX_BESCHREIBUNG = 2000; // Zeichen
export const MAX_DAUER = 30 * 86400; // Sekunden; ein vergessenes Training läuft nicht endlos
export const MAX_MINUTEN = 1440; // größte Dauer, die sich von Hand eintragen lässt
export const FREI = 'frei';
export const FREI_NAME = 'Freies Training';

const TAG_MS = 86400000;
const WOCHENTAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const zwei = (n) => String(n).padStart(2, '0');

/* ---------- Kalender ---------- */

/** Lokaler Kalendertag eines Zeitpunkts. */
export function tagVon(datum = new Date()) {
  return `${datum.getFullYear()}-${zwei(datum.getMonth() + 1)}-${zwei(datum.getDate())}`;
}

function teile(tag) {
  const [j, m, t] = tag.split('-').map(Number);
  return { j, m, t };
}

function alsUtc(tag) {
  const { j, m, t } = teile(tag);
  return Date.UTC(j, m - 1, t);
}

function ausUtc(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${zwei(d.getUTCMonth() + 1)}-${zwei(d.getUTCDate())}`;
}

export function istTag(text) {
  return typeof text === 'string' && /^[12]\d{3}-\d{2}-\d{2}$/.test(text) && ausUtc(alsUtc(text)) === text;
}

export function tagPlus(tag, anzahl) {
  return ausUtc(alsUtc(tag) + anzahl * TAG_MS);
}

/** Montag der Woche, in der der Tag liegt. */
export function wochenStart(tag) {
  const wochentag = new Date(alsUtc(tag)).getUTCDay();
  return tagPlus(tag, -((wochentag + 6) % 7));
}

/** ISO-Kalenderwoche: Es zählt das Jahr, in dem der Donnerstag der Woche liegt. */
export function isoWoche(tag) {
  const donnerstag = tagPlus(wochenStart(tag), 3);
  const { j } = teile(donnerstag);
  const tageSeitNeujahr = (alsUtc(donnerstag) - Date.UTC(j, 0, 1)) / TAG_MS;
  return { jahr: j, woche: Math.floor(tageSeitNeujahr / 7) + 1 };
}

export function tagKurz(tag) {
  const { m, t } = teile(tag);
  return `${WOCHENTAGE[new Date(alsUtc(tag)).getUTCDay()]} ${zwei(t)}.${zwei(m)}.`;
}

export function tagLang(tag) {
  return `${tagKurz(tag)}${teile(tag).j}`;
}

/** "21.–27.12.2026", über Monats- und Jahresgrenzen entsprechend länger. */
export function wochenSpanne(montag) {
  const a = teile(montag);
  const b = teile(tagPlus(montag, 6));
  const ende = `${zwei(b.t)}.${zwei(b.m)}.${b.j}`;
  if (a.j !== b.j) return `${zwei(a.t)}.${zwei(a.m)}.${a.j}–${ende}`;
  if (a.m !== b.m) return `${zwei(a.t)}.${zwei(a.m)}.–${ende}`;
  return `${zwei(a.t)}.–${ende}`;
}

/* ---------- Zahlen ---------- */

const zahlFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2, useGrouping: false });
const runden = (n) => Math.round(n * 100) / 100;

export function formatZahl(n) {
  return n === null || n === undefined ? '' : zahlFormat.format(n);
}

export function formatGewicht(kg) {
  return kg === 0 ? 'ohne Gewicht' : `${formatZahl(kg)} kg`;
}

export function formatSatz({ gewicht, wdh }) {
  return `${formatGewicht(gewicht)} × ${formatZahl(wdh)}`;
}

export function formatDifferenz(kg) {
  if (kg === 0) return '±0 kg';
  return `${kg > 0 ? '+' : '−'}${formatZahl(Math.abs(kg))} kg`;
}

/** Text zu Kilogramm; Komma und Punkt erlaubt. null = leer oder ungültig. */
export function leseGewicht(text) {
  const t = String(text).trim();
  if (!/^\d*(?:[.,]\d{0,2})?$/.test(t) || !/\d/.test(t)) return null;
  const n = Number(t.replace(',', '.'));
  return n >= 0 && n <= MAX_GEWICHT ? n : null;
}

export function leseWdh(text) {
  const t = String(text).trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n <= MAX_WDH ? n : null;
}

/** Wert um einen Schritt ändern, in den erlaubten Grenzen. */
export function schritt(wert, delta, max) {
  return runden(Math.min(max, Math.max(0, (wert ?? 0) + delta)));
}

/* ---------- Namen ---------- */

export function sauberName(text) {
  return String(text).replace(/\s+/g, ' ').trim();
}

export function gleicherName(a, b) {
  return sauberName(a).toLocaleLowerCase('de') === sauberName(b).toLocaleLowerCase('de');
}

/** Beschreibung einer Übung: Zeilenumbrüche bleiben, Ränder und Überlänge fallen weg. */
export function sauberBeschreibung(text) {
  return String(text ?? '').replace(/\r\n?/g, '\n').trim().slice(0, MAX_BESCHREIBUNG).trimEnd();
}

/* ---------- Dauer ---------- */

/** Nur ein Training, das an seinem eigenen Kalendertag begann, hat eine Uhr; ein nachgetragenes nicht. */
export function mitUhr(tag) {
  return tag.datum === tagVon(new Date(tag.beginn));
}

/** Ganze Sekunden zwischen zwei Zeitstempeln, in den erlaubten Grenzen. */
export function dauerZwischen(beginn, ende) {
  return Math.min(MAX_DAUER, Math.max(0, Math.round((ende - beginn) / 1000)));
}

/** Dauer in Sekunden oder null. Einträge aus Version 1.0.0 haben das Feld noch nicht. */
export function dauerVon(tag) {
  if (tag.dauer !== undefined) return tag.dauer;
  return tag.ende !== null && mitUhr(tag) ? dauerZwischen(tag.beginn, tag.ende) : null;
}

export function formatDauer(sekunden) {
  if (sekunden < 60) return 'unter 1 Min.';
  const minuten = Math.round(sekunden / 60);
  const std = Math.floor(minuten / 60);
  const min = minuten % 60;
  return [std && `${std} Std.`, min && `${min} Min.`].filter(Boolean).join(' ');
}

/** Laufende Uhr: M:SS, ab einer Stunde H:MM:SS. */
export function formatLaufzeit(sekunden) {
  const s = Math.max(0, Math.floor(sekunden));
  const std = Math.floor(s / 3600);
  const min = Math.floor(s / 60) % 60;
  return std ? `${std}:${zwei(min)}:${zwei(s % 60)}` : `${min}:${zwei(s % 60)}`;
}

/** Text zu ganzen Minuten; null = leer oder ungültig. */
export function leseMinuten(text) {
  const t = String(text).trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n <= MAX_MINUTEN ? n : null;
}

/* ---------- Training ---------- */

const planSchluessel = (tag) => tag.planId ?? FREI;

function neuesterZuerst(a, b) {
  if (a.datum !== b.datum) return a.datum < b.datum ? 1 : -1;
  return b.beginn - a.beginn;
}

/**
 * Letztes beendetes Training mit abgehakten Sätzen der Übung: zuerst desselben
 * Plans, sonst irgendeines Plans. "bisDatum" sorgt beim Nachtragen dafür, dass
 * nur Trainings zählen, die an diesem Tag schon stattgefunden hatten.
 */
export function letztesMal(daten, { planId, uebungId, bisDatum = null }) {
  const jeTag = new Map();
  for (const s of daten.saetze) {
    if (!s.erledigt || s.uebungId !== uebungId) continue;
    if (!jeTag.has(s.trainingstagId)) jeTag.set(s.trainingstagId, []);
    jeTag.get(s.trainingstagId).push(s);
  }
  const tage = daten.trainingstage
    .filter((t) => t.ende !== null && jeTag.has(t.id) && (bisDatum === null || t.datum <= bisDatum))
    .sort(neuesterZuerst);
  const tag = tage.find((t) => t.planId === planId) ?? tage[0];
  if (!tag) return null;
  return { tag, saetze: jeTag.get(tag.id).sort((a, b) => a.nr - b.nr) };
}

/** Werte der Satzzeilen, mit denen eine Übung im Training beginnt. */
export function vorbelegung(daten, auswahl) {
  const letztes = letztesMal(daten, auswahl);
  if (!letztes) return [{ gewicht: null, wdh: null }];
  return letztes.saetze.map(({ gewicht, wdh }) => ({ gewicht, wdh }));
}

export function sicherungFaellig(daten, letzterExport, jetzt = Date.now()) {
  if (daten.trainingstage.filter((t) => t.ende !== null).length < 3) return false;
  return !letzterExport || jetzt - letzterExport > 14 * TAG_MS;
}

/* ---------- Rückblick ---------- */

/**
 * Bestwerte je Plan, Übung und Woche:
 * Map planSchluessel -> Map uebungId -> Map montag -> { gewicht, wdh }
 */
export function wochenIndex(daten) {
  const tage = new Map(daten.trainingstage.map((t) => [t.id, t]));
  const index = new Map();
  for (const s of daten.saetze) {
    const tag = tage.get(s.trainingstagId);
    if (!s.erledigt || !tag) continue;
    const plan = planSchluessel(tag);
    if (!index.has(plan)) index.set(plan, new Map());
    const uebungen = index.get(plan);
    if (!uebungen.has(s.uebungId)) uebungen.set(s.uebungId, new Map());
    const wochen = uebungen.get(s.uebungId);
    const montag = wochenStart(tag.datum);
    const bisher = wochen.get(montag);
    if (!bisher || s.gewicht > bisher.gewicht || (s.gewicht === bisher.gewicht && s.wdh > bisher.wdh)) {
      wochen.set(montag, { gewicht: s.gewicht, wdh: s.wdh });
    }
  }
  return index;
}

export function zeichenFuer(aktuell, vorher) {
  if (!vorher) return 'neu';
  if (aktuell.gewicht > vorher.gewicht) return 'steigt';
  if (aktuell.gewicht < vorher.gewicht) return 'sinkt';
  return 'gleich';
}

/** Alle Wochen einer Übung in einem Plan bis "bisMontag", älteste zuerst, je mit Zeichen. */
function wochenReihe(wochen, bisMontag) {
  const reihe = [];
  for (const montag of [...wochen.keys()].filter((m) => m <= bisMontag).sort()) {
    const wert = wochen.get(montag);
    const vorher = reihe.at(-1) ?? null;
    reihe.push({ montag, ...wert, zeichen: zeichenFuer(wert, vorher) });
  }
  return reihe;
}

export function verlauf(index, plan, uebungId, bisMontag, anzahl = 8) {
  const wochen = index.get(plan)?.get(uebungId);
  return wochen ? wochenReihe(wochen, bisMontag).slice(-anzahl) : [];
}

function planName(daten, plan) {
  if (plan === FREI) return FREI_NAME;
  const vorhanden = daten.plaene.find((p) => p.id === plan);
  if (vorhanden) return vorhanden.name;
  // Gelöschter Plan: Der jüngste Trainingstag trägt den Namen noch.
  const tag = daten.trainingstage.filter((t) => t.planId === plan).sort(neuesterZuerst)[0];
  return tag?.planName ?? 'Gelöschter Plan';
}

export function rueckblick(daten, index, montag) {
  const namen = new Map(daten.uebungen.map((u) => [u.id, u.name]));
  const gruppen = [];
  for (const [plan, uebungen] of index) {
    const zeilen = [];
    for (const [uebungId, wochen] of uebungen) {
      if (!wochen.has(montag)) continue;
      const reihe = wochenReihe(wochen, montag);
      const aktuell = reihe.at(-1);
      const vorher = reihe.at(-2) ?? null;
      zeilen.push({
        uebungId,
        name: namen.get(uebungId) ?? 'Unbekannte Übung',
        zeichen: aktuell.zeichen,
        aktuell: { gewicht: aktuell.gewicht, wdh: aktuell.wdh },
        vorher: vorher && { gewicht: vorher.gewicht, wdh: vorher.wdh, montag: vorher.montag },
        differenz: vorher ? runden(aktuell.gewicht - vorher.gewicht) : null,
      });
    }
    if (!zeilen.length) continue;
    const folge = daten.plaene.find((p) => p.id === plan)?.uebungIds ?? [];
    const platz = (z) => (folge.includes(z.uebungId) ? folge.indexOf(z.uebungId) : folge.length);
    zeilen.sort((a, b) => platz(a) - platz(b) || a.name.localeCompare(b.name, 'de'));
    const zaehler = { steigt: 0, gleich: 0, sinkt: 0, neu: 0 };
    for (const z of zeilen) zaehler[z.zeichen] += 1;
    gruppen.push({ plan, name: planName(daten, plan), zeilen, zaehler });
  }
  // Pläne nach Namen, freies Training immer am Ende.
  return gruppen.sort((a, b) => (a.plan === FREI) - (b.plan === FREI) || a.name.localeCompare(b.name, 'de'));
}

/* ---------- Sicherung ---------- */

const BILD_MUSTER = /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/;

export function baueSicherung(daten, einstellungen, jetzt = new Date()) {
  return {
    format: FORMAT,
    version: FORMAT_VERSION,
    exportiertAm: jetzt.toISOString(),
    uebungen: daten.uebungen,
    plaene: daten.plaene,
    trainingstage: daten.trainingstage,
    saetze: daten.saetze,
    einstellungen,
  };
}

class SicherungsFehler extends Error {}

/**
 * Prüft den Text einer Sicherungsdatei vollständig, bevor irgendetwas ersetzt wird.
 * Ergebnis: { ok: true, daten, einstellungen, zusammenfassung } oder { ok: false, fehler }.
 * Übernommen werden nur die bekannten Felder.
 */
export function pruefeSicherung(text) {
  try {
    return pruefe(text);
  } catch (e) {
    if (e instanceof SicherungsFehler) return { ok: false, fehler: e.message };
    throw e;
  }
}

function pruefe(text) {
  const verlange = (bedingung, meldung) => {
    if (!bedingung) throw new SicherungsFehler(meldung);
  };
  const istObjekt = (x) => typeof x === 'object' && x !== null && !Array.isArray(x);
  const istText = (x) => typeof x === 'string' && x.trim() !== '';
  const istZeit = (x) => Number.isFinite(x) && x >= 0;

  let roh;
  try {
    roh = JSON.parse(text);
  } catch {
    throw new SicherungsFehler('Die Datei ist keine lesbare Sicherung (kein gültiges JSON).');
  }
  verlange(istObjekt(roh) && roh.format === FORMAT, 'Die Datei ist keine Trainingslog-Sicherung.');
  verlange(
    roh.version === FORMAT_VERSION,
    `Die Sicherung hat die Version ${String(roh.version)}, diese App liest Version ${FORMAT_VERSION}.`,
  );
  verlange(
    typeof roh.exportiertAm === 'string' && !Number.isNaN(Date.parse(roh.exportiertAm)),
    'Das Exportdatum fehlt oder ist ungültig.',
  );

  const liste = (feld, bezeichnung, wandle) => {
    verlange(Array.isArray(roh[feld]), `Der Abschnitt „${feld}“ fehlt.`);
    const ids = new Set();
    return roh[feld].map((eintrag, i) => {
      const wo = `${bezeichnung} Nr. ${i + 1}`;
      verlange(istObjekt(eintrag) && istText(eintrag.id), `${wo}: Die Kennung fehlt.`);
      verlange(!ids.has(eintrag.id), `${wo}: Die Kennung kommt doppelt vor.`);
      ids.add(eintrag.id);
      return wandle(eintrag, wo);
    });
  };

  const uebungen = liste('uebungen', 'Übung', (u, wo) => {
    verlange(istText(u.name), `${wo}: Der Name fehlt.`);
    verlange(u.bild === null || (typeof u.bild === 'string' && BILD_MUSTER.test(u.bild)), `${wo}: Das Bild ist ungültig.`);
    verlange(typeof u.archiviert === 'boolean', `${wo}: Die Angabe „archiviert“ fehlt.`);
    verlange(istZeit(u.angelegtAm), `${wo}: Das Anlagedatum ist ungültig.`);
    // Seit 1.1.0; in älteren Sicherungen fehlt das Feld.
    verlange(
      u.beschreibung === undefined || (typeof u.beschreibung === 'string' && u.beschreibung.length <= MAX_BESCHREIBUNG),
      `${wo}: Die Beschreibung ist ungültig oder länger als ${MAX_BESCHREIBUNG} Zeichen.`,
    );
    return {
      id: u.id, name: u.name, beschreibung: sauberBeschreibung(u.beschreibung),
      bild: u.bild, archiviert: u.archiviert, angelegtAm: u.angelegtAm,
    };
  });
  const uebungIds = new Set(uebungen.map((u) => u.id));

  const verweise = (ids, wo) => {
    verlange(Array.isArray(ids), `${wo}: Die Übungsliste fehlt.`);
    for (const id of ids) verlange(uebungIds.has(id), `${wo}: Verweis auf eine Übung, die in der Datei fehlt.`);
    return [...new Set(ids)];
  };

  const plaene = liste('plaene', 'Plan', (p, wo) => {
    verlange(istText(p.name), `${wo}: Der Name fehlt.`);
    verlange(istZeit(p.angelegtAm), `${wo}: Das Anlagedatum ist ungültig.`);
    return { id: p.id, name: p.name, uebungIds: verweise(p.uebungIds, wo), angelegtAm: p.angelegtAm };
  });

  const trainingstage = liste('trainingstage', 'Trainingstag', (t, wo) => {
    verlange(istTag(t.datum), `${wo}: Das Datum ist ungültig.`);
    // Der Plan selbst darf fehlen: Gelöschte Pläne leben im Trainingstag als Name weiter.
    verlange(t.planId === null || istText(t.planId), `${wo}: Die Plan-Angabe ist ungültig.`);
    verlange(istText(t.planName), `${wo}: Der Planname fehlt.`);
    verlange(istZeit(t.beginn), `${wo}: Der Beginn ist ungültig.`);
    verlange(t.ende === null || istZeit(t.ende), `${wo}: Das Ende ist ungültig.`);
    verlange(
      t.dauer === undefined || t.dauer === null || (Number.isInteger(t.dauer) && t.dauer >= 0 && t.dauer <= MAX_DAUER),
      `${wo}: Die Dauer ist ungültig.`,
    );
    const folge = t.uebungIds === undefined ? [] : verweise(t.uebungIds, wo);
    return {
      id: t.id, datum: t.datum, planId: t.planId, planName: t.planName, beginn: t.beginn, ende: t.ende, uebungIds: folge,
      ...(t.dauer === undefined ? {} : { dauer: t.dauer }), // fehlend bleibt fehlend, siehe dauerVon
    };
  });
  const tagIds = new Set(trainingstage.map((t) => t.id));
  verlange(trainingstage.filter((t) => t.ende === null).length <= 1, 'Die Sicherung enthält mehr als ein laufendes Training.');

  const saetze = liste('saetze', 'Satz', (s, wo) => {
    verlange(tagIds.has(s.trainingstagId), `${wo}: Verweis auf einen Trainingstag, der in der Datei fehlt.`);
    verlange(uebungIds.has(s.uebungId), `${wo}: Verweis auf eine Übung, die in der Datei fehlt.`);
    verlange(Number.isInteger(s.nr) && s.nr >= 1, `${wo}: Die Satznummer ist ungültig.`);
    verlange(typeof s.erledigt === 'boolean', `${wo}: Die Angabe „erledigt“ fehlt.`);
    // Leere Werte gibt es nur in noch nicht abgehakten Zeilen eines laufenden Trainings.
    const leerErlaubt = !s.erledigt;
    verlange(
      (leerErlaubt && s.gewicht === null) || (Number.isFinite(s.gewicht) && s.gewicht >= 0 && s.gewicht <= MAX_GEWICHT),
      `${wo}: Das Gewicht ist ungültig.`,
    );
    verlange(
      (leerErlaubt && s.wdh === null) || (Number.isInteger(s.wdh) && s.wdh >= 0 && s.wdh <= MAX_WDH),
      `${wo}: Die Wiederholungen sind ungültig.`,
    );
    return {
      id: s.id, trainingstagId: s.trainingstagId, uebungId: s.uebungId,
      nr: s.nr, gewicht: s.gewicht, wdh: s.wdh, erledigt: s.erledigt,
    };
  });

  const e = roh.einstellungen;
  verlange(istObjekt(e) && SCHRITTWEITEN.includes(e.schrittweite), 'Die Einstellungen fehlen oder sind ungültig.');
  verlange(e.letzterExport === null || istZeit(e.letzterExport), 'Der Zeitpunkt des letzten Exports ist ungültig.');

  return {
    ok: true,
    daten: { uebungen, plaene, trainingstage, saetze },
    einstellungen: { schrittweite: e.schrittweite, letzterExport: e.letzterExport },
    zusammenfassung: {
      uebungen: uebungen.length,
      plaene: plaene.length,
      trainingstage: trainingstage.length,
      saetze: saetze.length,
      exportiertAm: roh.exportiertAm,
    },
  };
}
