// Rückblick: Wochenvergleich, Liste der Trainingstage, einzelner Tag zum Nachbessern.

import * as sp from './speicher.js';
import {
  formatDifferenz, formatSatz, isoWoche, istTag, rueckblick, tagLang, tagPlus, tagVon,
  verlauf, wochenIndex, wochenSpanne, wochenStart,
} from './logik.js';
import { satzKopf, satzZeile } from './satzzeile.js';
import { frage, h, knopf, leer, melde, nav, symbol, symbolKnopf } from './ui.js';

const ZEICHEN = { steigt: '▲', gleich: '●', sinkt: '▼', neu: '✦' };

let ansicht = 'woche';
let gewaehlteWoche = null; // null = laufende Woche

const zeichen = (art) => h('span', { class: `zeichen ${art}` }, `${ZEICHEN[art]} ${art}`);

/** "KW 51", bei anderem Jahr als der Bezugswoche "KW 51/2025". */
function kw(montag, bezug) {
  const { jahr, woche } = isoWoche(montag);
  return jahr === isoWoche(bezug).jahr ? `KW ${woche}` : `KW ${woche}/${jahr}`;
}

export function ansichtRueckblick() {
  const reiter = (wert, text) => h('button', {
    type: 'button', 'aria-pressed': String(ansicht === wert),
    onclick: () => { ansicht = wert; nav.zeichne({ nachOben: true }); },
  }, text);
  return {
    titel: 'Rückblick',
    inhalt: [
      h('div', { class: 'umschalter', role: 'group', 'aria-label': 'Ansicht' }, reiter('woche', 'Woche'), reiter('tage', 'Tage')),
      ...(ansicht === 'woche' ? wochenAnsicht() : tageAnsicht()),
    ],
  };
}

/* ---------- Woche ---------- */

function verlaufsListe(index, plan, uebungId, montag) {
  const reihe = verlauf(index, plan, uebungId, montag).reverse();
  const hoechstes = Math.max(...reihe.map((w) => w.gewicht));
  return h('ul', { class: 'verlauf' }, reihe.map((w) => {
    const balken = h('span', { class: `balken ${w.zeichen}` });
    balken.style.width = `${hoechstes ? (w.gewicht / hoechstes) * 100 : 0}%`;
    return h('li', {},
      h('span', { class: 'woche' }, kw(w.montag, montag)),
      h('span', { class: 'wert' }, formatSatz(w)),
      zeichen(w.zeichen),
      h('span', { class: 'schiene', 'aria-hidden': 'true' }, balken));
  }));
}

function wochenZeile(z, gruppe, index, montag) {
  const mehr = h('div', { class: 'mehr', hidden: true });
  const knopfEl = h('button', {
    type: 'button', class: 'vergleich', 'aria-expanded': 'false',
    onclick: () => {
      if (!mehr.firstChild) mehr.append(verlaufsListe(index, gruppe.plan, z.uebungId, montag));
      mehr.hidden = !mehr.hidden;
      knopfEl.setAttribute('aria-expanded', String(!mehr.hidden));
    },
  },
  h('span', { class: 'name' }, z.name),
  zeichen(z.zeichen),
  h('span', { class: 'aktuell' }, formatSatz(z.aktuell)),
  h('span', { class: 'differenz' }, z.vorher ? formatDifferenz(z.differenz) : ''),
  h('span', { class: 'vorher' }, z.vorher
    ? `vorher ${formatSatz(z.vorher)} (${kw(z.vorher.montag, montag)})`
    : 'keine frühere Woche in diesem Plan'),
  symbol('runter'));
  return h('li', {}, knopfEl, mehr);
}

function zusammenfassung({ steigt, gleich, sinkt, neu }) {
  const teil = (n, art, text) => h('span', { class: `zeichen ${art}`, 'aria-label': `${n} ${art}` }, text);
  return h('p', { class: 'summe' },
    teil(steigt, 'steigt', `${steigt} ▲`), ' · ', teil(gleich, 'gleich', `${gleich} ●`), ' · ',
    teil(sinkt, 'sinkt', `${sinkt} ▼`), ' · ', teil(neu, 'neu', `${neu} neu`));
}

function wochenAnsicht() {
  const laufende = wochenStart(tagVon());
  const montag = gewaehlteWoche ?? laufende;
  const gehe = (ziel) => {
    gewaehlteWoche = ziel >= laufende ? null : ziel;
    nav.zeichne({ nachOben: true });
  };
  const daten = sp.daten();
  const index = wochenIndex(daten);
  const gruppen = rueckblick(daten, index, montag);
  const { jahr, woche } = isoWoche(montag);

  return [
    h('div', { class: 'wochenkopf' },
      symbolKnopf('links', 'Vorige Woche', () => gehe(tagPlus(montag, -7))),
      h('h2', {}, `KW ${woche}`, h('small', { 'aria-label': `Jahr ${jahr}, ${wochenSpanne(montag)}` }, wochenSpanne(montag))),
      symbolKnopf('rechts', 'Nächste Woche', () => gehe(tagPlus(montag, 7)), { disabled: montag >= laufende })),
    montag < laufende && knopf('Zur laufenden Woche', () => gehe(laufende), 'voll leiser'),
    ...gruppen.map((g) => h('section', { class: 'karte' },
      h('header', { class: 'kartenkopf' }, h('h2', {}, g.name), zusammenfassung(g.zaehler)),
      h('ul', { class: 'vergleiche' }, g.zeilen.map((z) => wochenZeile(z, g, index, montag))))),
    !gruppen.length && leer(montag === laufende
      ? 'In dieser Woche ist noch kein Satz abgehakt.'
      : 'In dieser Woche wurde nicht trainiert.'),
  ];
}

/* ---------- Tage ---------- */

function tageAnsicht() {
  const { trainingstage, saetze } = sp.daten();
  if (!trainingstage.length) {
    return [leer('Noch keine Trainingstage.', h('a', { class: 'knopf haupt', href: '#/training' }, 'Zum Training'))];
  }
  const anzahl = new Map();
  for (const s of saetze) if (s.erledigt) anzahl.set(s.trainingstagId, (anzahl.get(s.trainingstagId) ?? 0) + 1);
  const wochen = new Map();
  for (const t of trainingstage.sort((a, b) => b.datum.localeCompare(a.datum) || b.beginn - a.beginn)) {
    const montag = wochenStart(t.datum);
    if (!wochen.has(montag)) wochen.set(montag, []);
    wochen.get(montag).push(t);
  }
  return [...wochen].map(([montag, tage]) => h('section', {},
    h('h2', { class: 'abschnitt' }, `KW ${isoWoche(montag).woche} · ${wochenSpanne(montag)}`),
    h('ul', { class: 'liste' }, tage.map((t) => {
      const n = anzahl.get(t.id) ?? 0;
      return h('li', {}, h('a', { class: 'zeile', href: t.ende === null ? '#/training' : `#/tag/${t.id}` },
        h('span', { class: 'name' }, `${tagLang(t.datum)} · ${t.planName}`,
          h('small', {}, `${n === 1 ? '1 Satz' : `${n} Sätze`}${t.ende === null ? ' · läuft' : ''}`)),
        symbol('rechts')));
    }))));
}

export function ansichtTag(id) {
  const tag = sp.trainingstag(id);
  if (!tag || tag.ende === null) return null;
  const gruppen = sp.uebungenVonTag(tag);

  const datum = h('input', {
    type: 'date', value: tag.datum, max: tagVon(),
    onchange: () => {
      if (!istTag(datum.value) || datum.value > tagVon()) {
        datum.value = tag.datum;
        return melde('Bitte ein gültiges Datum wählen, das nicht in der Zukunft liegt.', true);
      }
      sp.aendereDatum(tag, datum.value);
      nav.zeichne();
    },
  });

  const loescheSatz = async (satz) => {
    const ja = await frage('Satz löschen?', `Satz ${satz.nr} (${formatSatz(satz)}) wird gelöscht.`, 'Löschen', { gefahr: true });
    if (!ja) return;
    sp.loescheSatz(satz);
    nav.zeichne();
  };

  return {
    titel: tag.planName,
    unterzeile: tagLang(tag.datum),
    zurueck: '#/rueckblick',
    inhalt: [
      h('label', { class: 'feld' }, 'Datum', datum),
      ...gruppen.map(({ uebung, saetze }) => h('section', { class: 'karte' },
        h('header', { class: 'kartenkopf' }, h('h2', {}, uebung.name)),
        h('div', { class: 'saetze' }, satzKopf(), saetze.map((s) => satzZeile(s, { loesche: loescheSatz }))),
        h('div', { class: 'reihe' }, knopf('+ Satz', () => {
          sp.neuerSatz(tag.id, uebung.id, true);
          nav.zeichne();
        })))),
      !gruppen.length && leer('Dieser Trainingstag hat keine Sätze mehr.'),
      knopf('Trainingstag löschen', async () => {
        const ja = await frage('Trainingstag löschen?', `${tag.planName} vom ${tagLang(tag.datum)} wird mit allen Sätzen gelöscht.`, 'Löschen', { gefahr: true });
        if (!ja) return;
        sp.loescheTag(tag);
        nav.gehe('#/rueckblick');
      }, 'gefahr-text voll'),
    ],
  };
}
