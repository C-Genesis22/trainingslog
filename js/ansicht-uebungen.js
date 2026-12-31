// Übungen: Liste, Formular mit Bild, Auswahlblatt für Pläne und Training.

import * as sp from './speicher.js';
import { MAX_BESCHREIBUNG, sauberName } from './logik.js';
import { blatt, frage, h, knopf, leer, melde, nav, symbol } from './ui.js';

const MAX_KANTE = 720;

/** Bild verkleinern und als JPEG-Data-URL liefern. */
async function verkleinere(datei) {
  const adresse = URL.createObjectURL(datei);
  try {
    const bild = new Image();
    bild.src = adresse;
    await bild.decode();
    const faktor = Math.min(1, MAX_KANTE / Math.max(bild.naturalWidth, bild.naturalHeight));
    const flaeche = document.createElement('canvas');
    flaeche.width = Math.max(1, Math.round(bild.naturalWidth * faktor));
    flaeche.height = Math.max(1, Math.round(bild.naturalHeight * faktor));
    const stift = flaeche.getContext('2d');
    stift.fillStyle = '#fff'; // JPEG kennt keine Transparenz
    stift.fillRect(0, 0, flaeche.width, flaeche.height);
    stift.drawImage(bild, 0, 0, flaeche.width, flaeche.height);
    const ergebnis = flaeche.toDataURL('image/jpeg', 0.72);
    if (!ergebnis.startsWith('data:image/jpeg;base64,')) throw new Error('Umwandlung nicht möglich');
    return ergebnis;
  } finally {
    URL.revokeObjectURL(adresse);
  }
}

export function vorschau(u) {
  return u.bild
    ? h('img', { class: 'vorschau', src: u.bild, alt: '', loading: 'lazy', decoding: 'async' })
    : h('span', { class: 'vorschau ohne' }, symbol('training'));
}

/** Übung anlegen (u = null) oder bearbeiten. Liefert die gespeicherte Übung oder undefined. */
export function uebungsFormular(u = null, startName = '') {
  return blatt(u ? 'Übung bearbeiten' : 'Neue Übung', (schliesse) => {
    let bild = u?.bild ?? null;
    let bestaetigterName = null; // Dublette, die Nico trotzdem will

    const name = h('input', {
      type: 'text', value: u?.name ?? startName, maxlength: 80, autocomplete: 'off',
      oninput: () => {
        hinweis.replaceChildren();
        sichern.textContent = 'Speichern';
        bestaetigterName = null;
      },
    });
    const hinweis = h('div', { class: 'hinweis', role: 'alert' });
    const beschreibung = h('textarea', { rows: 4, maxlength: MAX_BESCHREIBUNG, value: u?.beschreibung ?? '' });
    const bildflaeche = h('div', { class: 'bildflaeche' });
    const wahl = h('input', {
      type: 'file', accept: 'image/*', class: 'unsichtbar',
      onchange: async () => {
        const datei = wahl.files[0];
        wahl.value = '';
        if (!datei) return;
        sichern.disabled = true;
        try {
          bild = await verkleinere(datei);
          zeigeBild();
        } catch {
          melde('Das Bild lässt sich nicht lesen. Bitte ein anderes wählen.', true);
        } finally {
          sichern.disabled = false;
        }
      },
    });
    const zeigeBild = () => bildflaeche.replaceChildren(
      ...(bild ? [h('img', { src: bild, alt: 'Bild der Übung' })] : []),
      h('div', { class: 'reihe' },
        h('label', { class: 'knopf' }, bild ? 'Anderes Bild' : 'Bild wählen', wahl),
        ...(bild ? [knopf('Bild entfernen', () => { bild = null; zeigeBild(); })] : [])),
    );
    zeigeBild();

    const sichern = h('button', { class: 'knopf haupt voll' }, 'Speichern');

    const speichern = (e) => {
      e.preventDefault();
      const text = sauberName(name.value);
      if (!text) {
        hinweis.textContent = 'Bitte einen Namen eintragen.';
        name.focus();
        return;
      }
      const doppelt = sp.uebungMitName(text, u?.id);
      if (doppelt && bestaetigterName !== text) {
        bestaetigterName = text;
        sichern.textContent = 'Trotzdem speichern';
        hinweis.replaceChildren(h('p', {}, doppelt.archiviert
          ? `„${doppelt.name}“ gibt es schon, sie wurde früher gelöscht. Ihre Historie ist noch da.`
          : `„${doppelt.name}“ gibt es schon.`));
        if (doppelt.archiviert && !u) {
          hinweis.append(knopf('Alte Übung wiederherstellen', () => schliesse(sp.stelleWiederHer(doppelt)), 'voll'));
        }
        return;
      }
      schliesse(sp.speichereUebung({ id: u?.id, name: text, bild, beschreibung: beschreibung.value }));
    };

    const loeschen = async () => {
      const historie = sp.hatSaetze(u.id);
      const ja = await frage('Übung löschen?', historie
        ? `„${u.name}“ verschwindet aus Listen und Plänen. Die bisherigen Sätze bleiben im Rückblick lesbar.`
        : `„${u.name}“ wird gelöscht und aus allen Plänen genommen.`, 'Löschen', { gefahr: true });
      if (!ja) return;
      sp.entferneUebung(u);
      schliesse();
      nav.zeichne();
    };

    return h('form', { class: 'stapel', onsubmit: speichern },
      h('label', { class: 'feld' }, 'Name', name), hinweis,
      h('label', { class: 'feld' }, 'Beschreibung (freiwillig)', beschreibung), bildflaeche, sichern,
      u && knopf('Übung löschen', loeschen, 'gefahr-text voll'));
  }, { hoch: true });
}

/** Liste mit Suchfeld. "zeile(uebung)" baut eine Zeile, "fuss(suchtext)" optional etwas darunter. */
function suchListe(uebungen, zeile, fuss = () => null) {
  const liste = h('ul', { class: 'liste' });
  const unten = h('div', { class: 'stapel' });
  const eintraege = uebungen.map((u) => ({ text: u.name.toLocaleLowerCase('de'), el: h('li', {}, zeile(u)) }));
  liste.append(...eintraege.map((e) => e.el));
  const suche = h('input', {
    type: 'search', placeholder: 'Übung suchen', 'aria-label': 'Übung suchen', autocomplete: 'off',
    oninput: () => filtere(),
  });
  const filtere = () => {
    const woerter = suche.value.toLocaleLowerCase('de').split(/\s+/).filter(Boolean);
    let treffer = 0;
    for (const e of eintraege) {
      e.el.hidden = !woerter.every((w) => e.text.includes(w));
      if (!e.el.hidden) treffer += 1;
    }
    unten.replaceChildren(...[
      treffer === 0 && woerter.length ? h('p', { class: 'leise' }, 'Keine Übung gefunden.') : null,
      fuss(sauberName(suche.value)),
    ].filter(Boolean));
  };
  filtere();
  return [suche, liste, unten];
}

/** Knopf "neu anlegen" für die Auswahlblätter. */
function neuKnopf(suchtext, fertig) {
  if (!suchtext) {
    return knopf('Neue Übung anlegen', async () => {
      const u = await uebungsFormular();
      if (u) fertig(u);
    }, 'voll');
  }
  const vorhanden = sp.uebungMitName(suchtext);
  if (vorhanden && !vorhanden.archiviert) return null;
  return knopf(`„${vorhanden?.name ?? suchtext}“ neu anlegen`, () => {
    // Früher gelöschte Übung gleichen Namens: Historie wieder aufnehmen statt Dublette.
    fertig(vorhanden ? sp.stelleWiederHer(vorhanden) : sp.speichereUebung({ name: suchtext, bild: null }));
  }, 'haupt voll');
}

/** Eine Übung auswählen. Liefert die Übung oder undefined. */
export function waehleUebung(ausserIds) {
  const uebungen = sp.aktiveUebungen().filter((u) => !ausserIds.has(u.id));
  return blatt('Übung hinzufügen', (schliesse) => suchListe(
    uebungen,
    (u) => h('button', { type: 'button', class: 'zeile', onclick: () => schliesse(u) }, vorschau(u), h('span', { class: 'name' }, u.name)),
    (text) => neuKnopf(text, schliesse),
  ), { hoch: true });
}

/** Mehrere Übungen auswählen. Liefert die neue Liste der Kennungen oder undefined. */
export function waehleUebungen(vorherIds) {
  let gewaehlt = [...vorherIds];
  return blatt('Übungen wählen', (schliesse) => {
    const fertigKnopf = knopf('', () => schliesse(gewaehlt), 'haupt voll');
    const zaehle = () => {
      const n = gewaehlt.filter((id) => sp.uebung(id) && !sp.uebung(id).archiviert).length;
      fertigKnopf.textContent = `Übernehmen (${n})`;
    };
    zaehle();
    const inhalt = suchListe(
      sp.aktiveUebungen(),
      (u) => h('label', { class: 'zeile' },
        h('input', {
          type: 'checkbox', checked: gewaehlt.includes(u.id),
          onchange: (e) => {
            gewaehlt = e.target.checked ? [...gewaehlt, u.id] : gewaehlt.filter((id) => id !== u.id);
            zaehle();
          },
        }),
        vorschau(u), h('span', { class: 'name' }, u.name)),
      // Eine neu angelegte Übung wird gleich mit übernommen; das Blatt schließt dabei.
      (text) => neuKnopf(text, (u) => schliesse(gewaehlt.includes(u.id) ? gewaehlt : [...gewaehlt, u.id])),
    );
    return [...inhalt, h('div', { class: 'blattfuss' }, fertigKnopf)];
  }, { hoch: true });
}

export async function ladeBeispiele() {
  const anzahl = await sp.ladeBeispiele();
  if (anzahl === null) return;
  nav.zeichne();
  melde(anzahl ? `${anzahl} Beispielübungen angelegt.` : 'Alle Beispielübungen sind schon da.');
}

export function ansichtUebungen() {
  const uebungen = sp.aktiveUebungen();
  const bearbeite = async (u) => {
    const neu = await uebungsFormular(u);
    if (neu) nav.zeichne();
  };
  return {
    titel: 'Übungen',
    aktion: knopf('Neu', () => bearbeite(null), 'haupt'),
    inhalt: uebungen.length
      ? suchListe(uebungen, (u) => h('button', { type: 'button', class: 'zeile', onclick: () => bearbeite(u) },
        vorschau(u), h('span', { class: 'name' }, u.name), symbol('rechts')))
      : [leer('Noch keine Übungen. Lege eine eigene an oder lade gängige Kraftübungen als Start.',
        knopf('Übung anlegen', () => bearbeite(null), 'haupt'),
        knopf('Beispielübungen laden', ladeBeispiele))],
  };
}
