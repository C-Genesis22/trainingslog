// Eine Satzzeile: Gewicht und Wiederholungen mit Schrittknöpfen, rechts Haken oder Löschen.

import * as sp from './speicher.js';
import { MAX_GEWICHT, MAX_WDH, formatZahl, leseGewicht, leseWdh, schritt } from './logik.js';
import { h, symbol, symbolKnopf } from './ui.js';

const FELDER = {
  gewicht: { titel: 'Gewicht', einheit: 'kg', modus: 'decimal', lese: leseGewicht, max: MAX_GEWICHT, fehler: 'Gewicht: 0 bis 1000 kg, 0 = ohne Gewicht.' },
  wdh: { titel: 'Wiederholungen', einheit: 'Wdh.', modus: 'numeric', lese: leseWdh, max: MAX_WDH, fehler: 'Wiederholungen: ganze Zahl von 0 bis 999.' },
};

export const satzKopf = () => h('div', { class: 'satz satzkopf', 'aria-hidden': 'true' },
  h('span', { class: 'nr' }), h('span', {}, 'kg'), h('span', {}, 'Wdh.'), h('span', {}));

/** loesche: wird statt des Hakens angeboten (Nachbessern vergangener Tage). */
export function satzZeile(satz, { loesche = null } = {}) {
  const eingaben = {};
  const hinweis = h('p', { class: 'satzhinweis', role: 'alert' });

  const markiere = (feld, ungueltig) => {
    eingaben[feld].setAttribute('aria-invalid', String(ungueltig));
    hinweis.textContent = ungueltig ? FELDER[feld].fehler : '';
  };

  const gruppe = (feld) => {
    const f = FELDER[feld];
    const eingabe = h('input', {
      type: 'text', inputmode: f.modus, autocomplete: 'off', enterkeyhint: 'done', maxlength: 7,
      'aria-label': `${f.titel}, Satz ${satz.nr}`, value: formatZahl(satz[feld]),
      onfocus: () => eingabe.select(),
      onkeydown: (e) => { if (e.key === 'Enter') eingabe.blur(); },
      oninput: () => {
        const wert = f.lese(eingabe.value);
        markiere(feld, wert === null && eingabe.value.trim() !== '');
        // Ein abgehakter Satz behält seinen letzten gültigen Wert.
        if (wert !== null || !satz.erledigt) satz = sp.aendereSatz(satz, { [feld]: wert });
      },
      onblur: () => {
        eingabe.value = formatZahl(satz[feld]);
        markiere(feld, false);
      },
    });
    eingaben[feld] = eingabe;
    const aendere = (richtung) => {
      const weite = feld === 'gewicht' ? sp.einstellungen.schrittweite : 1;
      satz = sp.aendereSatz(satz, { [feld]: schritt(satz[feld], richtung * weite, f.max) });
      eingabe.value = formatZahl(satz[feld]);
      markiere(feld, false);
    };
    return h('div', { class: `gruppe ${feld}` },
      symbolKnopf('minus', `${f.titel} verringern, Satz ${satz.nr}`, () => aendere(-1)),
      eingabe,
      h('span', { class: 'einheit', 'aria-hidden': 'true' }, f.einheit),
      symbolKnopf('plus', `${f.titel} erhöhen, Satz ${satz.nr}`, () => aendere(1)));
  };

  const zeile = h('div', { class: 'satz', role: 'group', 'aria-label': `Satz ${satz.nr}` });

  const haken = loesche
    ? symbolKnopf('weg', `Satz ${satz.nr} löschen`, () => loesche(satz))
    : h('button', {
      type: 'button', class: 'haken', 'aria-label': `Satz ${satz.nr} erledigt`,
      onclick: () => {
        if (!satz.erledigt) {
          const fehlt = ['gewicht', 'wdh'].filter((f) => satz[f] === null);
          if (fehlt.length) {
            for (const f of fehlt) eingaben[f].setAttribute('aria-invalid', 'true');
            hinweis.textContent = 'Bitte Gewicht und Wiederholungen eintragen (0 kg = ohne Gewicht).';
            return;
          }
        }
        satz = sp.aendereSatz(satz, { erledigt: !satz.erledigt });
        zeigeStand();
      },
    }, symbol('haken'));

  const zeigeStand = () => {
    if (loesche) return;
    zeile.classList.toggle('erledigt', satz.erledigt);
    haken.setAttribute('aria-pressed', String(satz.erledigt));
  };
  zeigeStand();

  zeile.append(h('span', { class: 'nr' }, String(satz.nr)), gruppe('gewicht'), gruppe('wdh'), haken, hinweis);
  return zeile;
}
