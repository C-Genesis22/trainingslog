// Mehr: Sicherung, Speicherstatus, Einstellungen, Beispielübungen, Löschen, Version.

import * as sp from './speicher.js';
import { SCHRITTWEITEN, baueSicherung, formatZahl, pruefeSicherung, tagLang, tagVon } from './logik.js';
import { ladeBeispiele } from './ansicht-uebungen.js';
import { blatt, frage, h, knopf, melde, nav } from './ui.js';

const zeitText = (ms) => {
  const d = new Date(ms);
  return `${tagLang(tagVon(d))}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} Uhr`;
};

/* ---------- Sicherung ---------- */

function ladeHerunter(datei) {
  const adresse = URL.createObjectURL(datei);
  const link = h('a', { href: adresse, download: datei.name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(adresse), 60000);
}

async function exportiere() {
  const jetzt = new Date();
  const inhalt = JSON.stringify(baueSicherung(sp.daten(), { ...sp.einstellungen, letzterExport: jetzt.getTime() }, jetzt));
  const datei = new File([inhalt], `trainingslog-sicherung-${tagVon(jetzt)}.json`, { type: 'application/json' });
  let geteilt = false;
  if (navigator.canShare?.({ files: [datei] })) {
    try {
      await navigator.share({ files: [datei] });
      geteilt = true;
    } catch (e) {
      if (e?.name === 'AbortError') return melde('Export abgebrochen, es wurde nichts gesichert.');
      // Teilen verweigert: weiter mit dem Download.
    }
  }
  if (!geteilt) ladeHerunter(datei);
  await sp.setzeEinstellung({ letzterExport: jetzt.getTime() });
  nav.zeichne();
  melde(geteilt ? 'Sicherung übergeben.' : 'Sicherung als Download erstellt.');
}

const zeigeFehler = (text) => blatt('Sicherung nicht lesbar', (schliesse) => [
  h('p', {}, text),
  h('p', {}, 'Es wurde nichts geändert.'),
  knopf('Schließen', () => schliesse(), 'haupt voll'),
]);

async function leseEin(datei) {
  let ergebnis;
  try {
    ergebnis = pruefeSicherung(await datei.text());
  } catch {
    return zeigeFehler('Die Datei lässt sich nicht öffnen.');
  }
  if (!ergebnis.ok) return zeigeFehler(ergebnis.fehler);

  const z = ergebnis.zusammenfassung;
  const ja = await blatt('Sicherung einlesen?', (schliesse) => [
    h('dl', { class: 'werte' }, [
      ['Exportiert', zeitText(Date.parse(z.exportiertAm))],
      ['Übungen', z.uebungen], ['Pläne', z.plaene], ['Trainingstage', z.trainingstage], ['Sätze', z.saetze],
    ].map(([name, wert]) => h('div', {}, h('dt', {}, name), h('dd', {}, String(wert))))),
    h('p', {}, 'Alle Daten auf diesem Gerät werden durch die Sicherung ersetzt.'),
    h('div', { class: 'stapel' },
      knopf('Alles ersetzen', () => schliesse(true), 'gefahr voll'),
      knopf('Abbrechen', () => schliesse(false), 'voll')),
  ]);
  if (!ja) return;
  try {
    await sp.ersetzeAlles(ergebnis.daten, ergebnis.einstellungen);
  } catch (e) {
    return zeigeFehler(`Das Speichern ist fehlgeschlagen: ${e?.message ?? 'unbekannter Fehler'}`);
  }
  nav.zeichne();
  melde('Sicherung eingelesen.');
}

/* ---------- Speicher und Version ---------- */

async function zeigeSpeicher(schutz, platz, schutzKnopf) {
  if (!navigator.storage?.persisted) {
    schutz.textContent = 'Keine Auskunft vom System';
  } else {
    const ja = await navigator.storage.persisted();
    schutz.textContent = ja ? 'ja' : 'nein, das System entscheidet';
    schutzKnopf.hidden = ja;
  }
  const schaetzung = await navigator.storage?.estimate?.();
  platz.textContent = schaetzung?.usage === undefined ? 'unbekannt' : `${formatZahl(Math.round(schaetzung.usage / 104857.6) / 10)} MB`;
}

/** Die Version steht nur in sw.js. Der laufende Service Worker nennt sie, sonst wird die Datei gelesen. */
async function leseVersion() {
  const sw = navigator.serviceWorker?.controller;
  if (sw) {
    const antwort = await new Promise((fertig) => {
      const kanal = new MessageChannel();
      kanal.port1.onmessage = (e) => fertig(e.data);
      sw.postMessage('version', [kanal.port2]);
      setTimeout(() => fertig(null), 1500);
    });
    if (antwort) return antwort;
  }
  const text = await (await fetch('./sw.js')).text();
  return text.match(/const VERSION = '([^']+)'/)?.[1] ?? 'unbekannt';
}

export function ansichtMehr() {
  const { letzterExport, schrittweite } = sp.einstellungen;
  const eingabe = h('input', {
    type: 'file', accept: '.json,application/json', class: 'unsichtbar',
    onchange: () => {
      const datei = eingabe.files[0];
      eingabe.value = '';
      if (datei) leseEin(datei);
    },
  });

  const schutz = h('dd', {}, '…');
  const platz = h('dd', {}, '…');
  const version = h('dd', {}, '…');
  const schutzKnopf = knopf('Speicherschutz anfragen', async () => {
    const ja = await sp.bitteUmSchutz();
    zeigeSpeicher(schutz, platz, schutzKnopf);
    melde(ja ? 'Der Speicher ist geschützt.' : 'Das System hat den Schutz nicht zugesagt.');
  }, 'voll');
  const unbekannt = (el) => () => { el.textContent = 'unbekannt'; };
  zeigeSpeicher(schutz, platz, schutzKnopf).catch(unbekannt(platz));
  leseVersion().then((v) => { version.textContent = v; }).catch(unbekannt(version));

  const loesche = async () => {
    if (!(await frage('Alle Daten löschen?', 'Übungen, Pläne, Bilder und alle Trainingstage auf diesem Gerät werden gelöscht.', 'Weiter', { gefahr: true }))) return;
    if (!(await frage('Wirklich endgültig löschen?', 'Das lässt sich nur mit einer Sicherungsdatei rückgängig machen.', 'Endgültig löschen', { gefahr: true }))) return;
    try {
      await sp.loescheAlles();
    } catch (e) {
      return melde(`Löschen fehlgeschlagen: ${e?.message ?? 'unbekannter Fehler'}`, true);
    }
    nav.zeichne();
    melde('Alle Daten gelöscht.');
  };

  const abschnitt = (titel, ...inhalt) => h('section', { class: 'karte innen' }, h('h2', {}, titel), ...inhalt);
  return {
    titel: 'Mehr',
    inhalt: [
      abschnitt('Sicherung',
        h('p', { class: 'leise' }, letzterExport ? `Letzter Export: ${zeitText(letzterExport)}` : 'Noch nie exportiert.'),
        h('div', { class: 'stapel' },
          knopf('Sicherung exportieren', exportiere, 'haupt voll'),
          h('label', { class: 'knopf voll' }, 'Sicherung einlesen', eingabe))),
      abschnitt('Gewicht pro Tipp',
        h('div', { class: 'umschalter', role: 'group', 'aria-label': 'Schrittweite in Kilogramm' },
          SCHRITTWEITEN.map((w) => h('button', {
            type: 'button', 'aria-pressed': String(w === schrittweite),
            onclick: () => { sp.setzeEinstellung({ schrittweite: w }); nav.zeichne(); },
          }, `${formatZahl(w)} kg`)))),
      abschnitt('Übungen',
        h('p', { class: 'leise' }, '24 gängige Kraftübungen ohne Bild. Vorhandene Namen werden übersprungen.'),
        knopf('Beispielübungen laden', ladeBeispiele, 'voll')),
      abschnitt('Speicher',
        h('dl', { class: 'werte' },
          h('div', {}, h('dt', {}, 'Speicher geschützt'), schutz),
          h('div', {}, h('dt', {}, 'Belegt'), platz),
          h('div', {}, h('dt', {}, 'App-Version'), version)),
        h('p', { class: 'leise' }, 'Alle Daten liegen nur auf diesem Gerät. Geht es verloren oder wird die App entfernt, hilft nur die Sicherungsdatei, auch bei geschütztem Speicher.'),
        schutzKnopf),
      knopf('Alle Daten löschen', loesche, 'gefahr-text voll'),
    ],
  };
}
