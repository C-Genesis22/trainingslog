// Einstieg: Routen, Rahmen, Service Worker.

import * as sp from './speicher.js';
import { tagVon } from './logik.js';
import { ansichtTraining } from './ansicht-training.js';
import { ansichtPlaene, ansichtPlan } from './ansicht-plaene.js';
import { ansichtUebungen } from './ansicht-uebungen.js';
import { ansichtRueckblick, ansichtTag } from './ansicht-rueckblick.js';
import { ansichtMehr } from './ansicht-mehr.js';
import { h, knopf, leer, meldeSpeicherfehler, nav, symbol } from './ui.js';

const REITER = [
  ['training', 'Training'], ['plaene', 'Pläne'], ['uebungen', 'Übungen'], ['rueckblick', 'Rückblick'], ['mehr', 'Mehr'],
];

// Eine Ansicht liefert { titel, unterzeile?, zurueck?, aktion?, inhalt } oder null, wenn es den Eintrag nicht gibt.
// "unterzeile" ist ein Text, ein Element oder eine Liste aus beidem.
const ROUTEN = {
  training: { reiter: 'training', baue: ansichtTraining },
  plaene: { reiter: 'plaene', baue: (id) => (id ? ansichtPlan(id) : ansichtPlaene()) },
  uebungen: { reiter: 'uebungen', baue: ansichtUebungen },
  rueckblick: { reiter: 'rueckblick', baue: ansichtRueckblick },
  tag: { reiter: 'rueckblick', baue: ansichtTag },
  mehr: { reiter: 'mehr', baue: ansichtMehr },
};

const kopf = document.querySelector('#kopf');
const inhalt = document.querySelector('#inhalt');
const leiste = document.querySelector('#leiste');

let gezeichneterTag = null;

function zeichne({ nachOben = false } = {}) {
  const [, name, id] = location.hash.split('/');
  const route = ROUTEN[name] ?? ROUTEN.training;
  const ansicht = route.baue(id ? decodeURIComponent(id) : undefined);
  if (!ansicht) {
    location.replace(`#/${route.reiter}`);
    return;
  }
  const hoehe = window.scrollY;
  gezeichneterTag = tagVon();
  kopf.replaceChildren(...[
    ansicht.zurueck && h('a', { class: 'symbolknopf', href: ansicht.zurueck, 'aria-label': 'Zurück' }, symbol('links')),
    h('h1', {}, ansicht.titel, ansicht.unterzeile && h('small', {}, ansicht.unterzeile)),
    ansicht.aktion,
  ].filter(Boolean));
  inhalt.replaceChildren(...ansicht.inhalt.filter(Boolean));
  leiste.replaceChildren(...REITER.map(([ziel, text]) => h('a', {
    href: `#/${ziel}`, 'aria-current': route.reiter === ziel ? 'page' : null,
  }, symbol(ziel), text)));
  window.scrollTo(0, nachOben ? 0 : hoehe);
}

nav.zeichne = zeichne;

window.addEventListener('hashchange', () => {
  // Ein offenes Blatt gehört zur alten Ansicht (Zurück-Geste).
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  zeichne({ nachOben: true });
});

document.addEventListener('visibilitychange', () => {
  // Am nächsten Tag sollen Datum und laufende Woche stimmen, offene Eingaben aber bleiben.
  if (!document.hidden && gezeichneterTag && gezeichneterTag !== tagVon() && !document.querySelector('dialog[open]')) zeichne();
});

/* ---------- Service Worker ---------- */

async function registriereServiceWorker() {
  const lokal = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (!('serviceWorker' in navigator) || !(location.protocol === 'https:' || lokal)) return;
  if (new URLSearchParams(location.search).has('nosw')) return;

  const warSchonAktiv = Boolean(navigator.serviceWorker.controller);
  let laedtNeu = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Beim allerersten Laden übernimmt der Service Worker still, ohne Neuladen.
    if (!warSchonAktiv || laedtNeu) return;
    laedtNeu = true;
    location.reload();
  });

  const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
  const band = document.querySelector('#neueversion');
  const zeigeBand = () => {
    if (!reg.waiting || !navigator.serviceWorker.controller) return;
    band.replaceChildren(knopf('Neue Version verfügbar – jetzt laden', () => reg.waiting?.postMessage('skipWaiting'), 'voll'));
    band.hidden = false;
  };
  zeigeBand();
  reg.addEventListener('updatefound', () => {
    const neu = reg.installing;
    neu?.addEventListener('statechange', () => { if (neu.state === 'installed') zeigeBand(); });
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) reg.update().catch(() => {}); // ohne Netz kein Fehler
  });
}

/* ---------- Start ---------- */

async function starte() {
  try {
    await sp.starte({ fehler: meldeSpeicherfehler, fremdaenderung: () => zeichne() });
    zeichne();
  } catch (e) {
    console.error(e);
    kopf.replaceChildren(h('h1', {}, 'Trainingslog'));
    inhalt.replaceChildren(leer(
      `Der Datenspeicher lässt sich nicht öffnen: ${e?.message ?? 'unbekannter Fehler'}. Im privaten Modus oder bei gesperrten Websitedaten kann die App nichts speichern.`,
      knopf('Erneut versuchen', () => location.reload(), 'haupt'),
    ));
  }
}

starte();
registriereServiceWorker().catch((e) => console.warn('Service Worker nicht registriert:', e));
