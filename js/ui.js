// Bausteine der Oberfläche. Nutzertext läuft ausschließlich über Textknoten, nie als HTML.

/** Von app.js gesetzt, damit die Ansichten sich neu zeichnen lassen können. */
export const nav = {
  zeichne: () => {},
  gehe: (ziel) => {
    if (location.hash === ziel) nav.zeichne();
    else location.hash = ziel;
  },
};

export function h(tag, eigenschaften = {}, ...kinder) {
  const el = document.createElement(tag);
  for (const [name, wert] of Object.entries(eigenschaften)) {
    if (wert === undefined || wert === null || wert === false) continue;
    if (name.startsWith('on')) el.addEventListener(name.slice(2), wert);
    else if (name === 'value' || name === 'checked') el[name] = wert;
    else el.setAttribute(name, wert === true ? '' : wert);
  }
  el.append(...kinder.flat().filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}

const FORMEN = {
  training: 'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12',
  plaene: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  uebungen: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  rueckblick: 'M4 20V10M10 20V4M16 20v-8M21 20H3',
  mehr: 'M5 12h.01M12 12h.01M19 12h.01',
  haken: 'M5 12.5l4.5 4.5L19 7.5',
  minus: 'M6 12h12',
  plus: 'M12 6v12M6 12h12',
  hoch: 'M6 15l6-6 6 6',
  runter: 'M6 9l6 6 6-6',
  links: 'M15 5l-7 7 7 7',
  rechts: 'M9 5l7 7-7 7',
  weg: 'M7 7l10 10M17 7L7 17',
};

export function symbol(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `symbol symbol-${name}`);
  svg.setAttribute('aria-hidden', 'true');
  const pfad = document.createElementNS(ns, 'path');
  pfad.setAttribute('d', FORMEN[name]);
  svg.append(pfad);
  return svg;
}

export const knopf = (text, onclick, klasse = '', mehr = {}) =>
  h('button', { type: 'button', class: `knopf ${klasse}`, onclick, ...mehr }, text);

export const symbolKnopf = (name, beschriftung, onclick, mehr = {}) =>
  h('button', { type: 'button', class: 'symbolknopf', 'aria-label': beschriftung, onclick, ...mehr }, symbol(name));

export const leer = (text, ...knoepfe) => h('div', { class: 'leer' }, h('p', {}, text), ...knoepfe);

/* ---------- Kurzmeldung ---------- */

let meldungsUhr = 0;

export function melde(text, istFehler = false) {
  document.querySelector('.meldung')?.remove();
  clearTimeout(meldungsUhr);
  const el = h('div', { class: `meldung${istFehler ? ' fehler' : ''}`, role: istFehler ? 'alert' : 'status' }, text);
  // Ein offener Dialog liegt über der Seite, die Meldung muss dann in ihn hinein.
  ([...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body).append(el);
  meldungsUhr = setTimeout(() => el.remove(), istFehler ? 8000 : 3000);
}

export function meldeSpeicherfehler(e) {
  console.error(e);
  const grund = e?.name === 'QuotaExceededError' ? 'Der Speicher ist voll.' : (e?.message ?? 'Unbekannter Fehler.');
  melde(`Speichern fehlgeschlagen: ${grund} Bitte die App neu laden und die letzte Eingabe prüfen.`, true);
}

/* ---------- Blatt von unten ---------- */

/**
 * Öffnet ein Blatt. "baue(schliesse)" liefert den Inhalt; schliesse(wert) beendet
 * das Blatt und wird zum Ergebnis. Abbruch ergibt undefined.
 */
export function blatt(titel, baue, { hoch = false } = {}) {
  return new Promise((fertig) => {
    // Das Ergebnis kommt sofort und wartet nicht auf "close": Das Ereignis kann sich
    // verspäten, und dann ließe sich dazwischen schon etwas anderes antippen.
    const schliesse = (wert) => {
      dialog.close();
      dialog.remove();
      fertig(wert);
    };
    const dialog = h('dialog', { class: `blatt${hoch ? ' hoch' : ''}`, 'aria-label': titel });
    dialog.append(
      h('div', { class: 'blattkopf' },
        h('h2', { tabindex: '-1', autofocus: true }, titel),
        symbolKnopf('weg', 'Schließen', () => schliesse())),
      h('div', { class: 'blattinhalt' }, baue(schliesse)),
    );
    // Escape-Taste und Schließen von außen (Zurück-Geste); nach schliesse() wirkungslos.
    dialog.addEventListener('close', () => {
      dialog.remove();
      fertig(undefined);
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

export async function frage(titel, text, ja, { gefahr = false, nein = 'Abbrechen' } = {}) {
  const antwort = await blatt(titel, (schliesse) => [
    h('p', {}, text),
    h('div', { class: 'stapel' },
      knopf(ja, () => schliesse(true), gefahr ? 'gefahr voll' : 'haupt voll'),
      knopf(nein, () => schliesse(false), 'voll')),
  ]);
  return antwort === true;
}

export async function frageName(titel, wert, ja) {
  return blatt(titel, (schliesse) => {
    const eingabe = h('input', { type: 'text', value: wert, maxlength: 80, autocomplete: 'off', 'aria-label': 'Name' });
    const hinweis = h('p', { class: 'hinweis', role: 'alert' });
    return h('form', {
      class: 'stapel',
      onsubmit: (e) => {
        e.preventDefault();
        if (eingabe.value.trim()) schliesse(eingabe.value);
        else hinweis.textContent = 'Bitte einen Namen eintragen.';
      },
    }, h('label', { class: 'feld' }, 'Name', eingabe), hinweis, h('button', { class: 'knopf haupt voll' }, ja));
  });
}
