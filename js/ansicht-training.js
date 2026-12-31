// Training: Start und laufendes Training.

import * as sp from './speicher.js';
import {
  formatLaufzeit, formatSatz, istTag, letztesMal, mitUhr, sicherungFaellig, tagKurz, tagLang, tagVon,
} from './logik.js';
import { waehleUebung } from './ansicht-uebungen.js';
import { satzKopf, satzZeile } from './satzzeile.js';
import { frage, h, knopf, leer, melde, nav, symbol } from './ui.js';

export function ansichtTraining() {
  const lauf = sp.laufendesTraining();
  return lauf ? laufend(lauf) : start();
}

function sicherungsBand() {
  if (!sicherungFaellig(sp.daten(), sp.einstellungen.letzterExport)) return null;
  return h('div', { class: 'band' },
    h('p', {}, sp.einstellungen.letzterExport
      ? 'Deine letzte Sicherung ist älter als 14 Tage.'
      : 'Deine Trainingsdaten sind noch nicht gesichert.'),
    h('a', { class: 'knopf', href: '#/mehr' }, 'Zur Sicherung'));
}

/* ---------- Start ---------- */

function start() {
  let geaendert = false;
  const datum = h('input', { type: 'date', value: tagVon(), max: tagVon(), onchange: () => { geaendert = true; } });

  const beginne = (plan) => {
    // Bleibt die App über Mitternacht offen, zählt der neue Tag.
    const tag = geaendert ? datum.value : tagVon();
    if (!istTag(tag)) return melde('Bitte ein gültiges Datum wählen.', true);
    if (tag > tagVon()) return melde('Das Datum liegt in der Zukunft.', true);
    sp.starteTraining(plan, tag);
    nav.zeichne({ nachOben: true });
  };

  const plaene = sp.planListe();
  return {
    titel: 'Training',
    inhalt: [
      sicherungsBand(),
      h('label', { class: 'feld' }, 'Datum', datum),
      plaene.length
        ? h('div', { class: 'stapel' }, plaene.map((p) => {
          const namen = sp.planUebungen(p).map((u) => u.name);
          return h('button', { type: 'button', class: 'startknopf', onclick: () => beginne(p) },
            h('strong', {}, p.name),
            h('span', {}, namen.length ? namen.join(' · ') : 'Noch keine Übungen im Plan'));
        }))
        : leer('Noch kein Plan. Lege zuerst Übungen an und stelle daraus einen Plan zusammen, oder trainiere frei.',
          h('a', { class: 'knopf haupt', href: '#/plaene' }, 'Zu den Plänen'),
          h('a', { class: 'knopf', href: '#/uebungen' }, 'Zu den Übungen')),
      knopf('Freies Training', () => beginne(null), 'voll'),
    ],
  };
}

/* ---------- Laufendes Training ---------- */

/** Laufende Zeit seit "beginn". Hört von selbst auf, sobald das Element nicht mehr in der Seite hängt. */
function uhr(beginn) {
  const el = h('span', { class: 'uhr', role: 'timer' });
  let wecker = 0;
  const zeige = () => {
    const ms = Date.now() - beginn;
    el.textContent = formatLaufzeit(ms / 1000);
    wecker = setTimeout(weiter, 1000 - (ms % 1000)); // zum nächsten Sekundenwechsel
  };
  const weiter = () => {
    clearTimeout(wecker);
    if (el.isConnected) zeige();
    else document.removeEventListener('visibilitychange', weiter);
  };
  document.addEventListener('visibilitychange', weiter);
  zeige();
  return el;
}

/** Knopf und eingeklappter Text zur Beschreibung; ohne Beschreibung nichts. */
function beschreibungsTeile(text) {
  if (!text) return [];
  const absatz = h('p', { class: 'beschreibung', hidden: true }, text);
  const klapper = h('button', {
    type: 'button', class: 'klapper', 'aria-expanded': 'false',
    onclick: () => {
      absatz.hidden = !absatz.hidden;
      klapper.setAttribute('aria-expanded', String(!absatz.hidden));
    },
  }, 'Beschreibung', symbol('runter'));
  return [klapper, absatz];
}

function karte(tag, uebungId) {
  const uebung = sp.uebung(uebungId);
  const letztes = letztesMal(sp.daten(), { planId: tag.planId, uebungId, bisDatum: tag.datum });
  const herkunft = letztes && letztes.tag.planId !== tag.planId ? `, ${letztes.tag.planName}` : '';
  const zeilen = h('div', { class: 'saetze' });
  const saetze = () => sp.saetzeVon(tag.id).filter((s) => s.uebungId === uebungId);
  const zeichneZeilen = () => zeilen.replaceChildren(satzKopf(), ...saetze().map((s) => satzZeile(s)));
  zeichneZeilen();
  const [klapper, beschreibung] = beschreibungsTeile(uebung.beschreibung);

  const entferne = async () => {
    const alle = saetze();
    const letzter = alle.at(-1);
    if (alle.length === 1) {
      const ja = await frage('Übung entfernen?', `Das ist der letzte Satz. „${uebung.name}“ verschwindet aus diesem Training, der Plan bleibt gleich.`, 'Entfernen', { gefahr: true });
      if (!ja) return;
    } else if (letzter.erledigt) {
      const ja = await frage('Satz entfernen?', `Satz ${letzter.nr} (${formatSatz(letzter)}) ist schon abgehakt.`, 'Entfernen', { gefahr: true });
      if (!ja) return;
    }
    sp.loescheSatz(letzter);
    if (alle.length === 1) nav.zeichne();
    else zeichneZeilen();
  };

  return h('section', { class: 'karte' },
    h('header', { class: `kartenkopf${uebung.bild ? ' mitbild' : ''}` },
      uebung.bild && h('img', { src: uebung.bild, alt: '', decoding: 'async' }),
      h('h2', {}, uebung.name),
      h('p', {}, letztes
        ? `Letztes Mal (${tagKurz(letztes.tag.datum)}${herkunft}): ${letztes.saetze.map(formatSatz).join(' · ')}`
        : 'Zum ersten Mal'),
      klapper),
    beschreibung,
    zeilen,
    h('div', { class: 'reihe' },
      knopf('+ Satz', () => { sp.neuerSatz(tag.id, uebungId); zeichneZeilen(); }),
      knopf('Satz entfernen', entferne, 'leiser')));
}

function laufend(tag) {
  const gruppen = sp.uebungenVonTag(tag);

  const dazu = async () => {
    const u = await waehleUebung(new Set(sp.uebungenVonTag(tag).map((g) => g.uebung.id)));
    if (!u) return;
    sp.nimmUebungDazu(sp.trainingstag(tag.id), u.id);
    nav.zeichne();
    document.querySelector('.karte:last-of-type')?.scrollIntoView({ block: 'start' });
  };

  const verwerfe = async (text) => {
    if (!(await frage('Training verwerfen?', text, 'Verwerfen', { gefahr: true, nein: 'Weiter trainieren' }))) return;
    sp.loescheTag(tag);
    nav.zeichne({ nachOben: true });
  };

  const beende = async () => {
    const saetze = sp.saetzeVon(tag.id);
    const fertig = saetze.filter((s) => s.erledigt).length;
    if (!fertig) return verwerfe('Es ist kein Satz abgehakt. Soll der Trainingstag verworfen werden?');
    const offen = saetze.length - fertig;
    const text = `${fertig === 1 ? '1 Satz wird' : `${fertig} Sätze werden`} gespeichert.${
      offen ? ` ${offen === 1 ? '1 nicht abgehakte Zeile verfällt' : `${offen} nicht abgehakte Zeilen verfallen`}.` : ''}`;
    if (!(await frage('Training beenden?', text, 'Beenden', { nein: 'Weiter trainieren' }))) return;
    if (await sp.beendeTraining(sp.trainingstag(tag.id))) melde('Training gespeichert.');
    nav.zeichne({ nachOben: true });
  };

  return {
    titel: tag.planName,
    unterzeile: mitUhr(tag) ? [`${tagLang(tag.datum)} · `, uhr(tag.beginn)] : tagLang(tag.datum),
    inhalt: [
      sicherungsBand(),
      ...(gruppen.length
        ? gruppen.map((g) => karte(tag, g.uebung.id))
        : [leer('Noch keine Übung in diesem Training.')]),
      h('div', { class: 'stapel' },
        knopf('Übung hinzufügen', dazu, 'voll'),
        knopf('Training beenden', beende, 'haupt voll'),
        knopf('Training verwerfen', () => verwerfe('Alle Sätze dieses Trainings gehen verloren.'), 'gefahr-text voll')),
    ],
  };
}
