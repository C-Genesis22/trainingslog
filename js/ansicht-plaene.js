// Pläne: Liste und Bearbeitung eines Plans.

import * as sp from './speicher.js';
import { waehleUebungen, vorschau } from './ansicht-uebungen.js';
import { frage, frageName, h, knopf, leer, nav, symbol, symbolKnopf } from './ui.js';

const anzahlText = (n) => (n === 1 ? '1 Übung' : `${n} Übungen`);

async function neuerPlan() {
  const name = await frageName('Neuer Plan', '', 'Anlegen');
  if (name) nav.gehe(`#/plaene/${sp.speicherePlan({ name }).id}`);
}

export function ansichtPlaene() {
  const plaene = sp.planListe();
  return {
    titel: 'Pläne',
    aktion: knopf('Neu', neuerPlan, 'haupt'),
    inhalt: plaene.length
      ? [h('ul', { class: 'liste' }, plaene.map((p) => h('li', {},
        h('a', { class: 'zeile', href: `#/plaene/${p.id}` },
          h('span', { class: 'name' }, p.name, h('small', {}, anzahlText(sp.planUebungen(p).length))),
          symbol('rechts')))))]
      : [leer('Noch kein Plan. Ein Plan ist eine geordnete Liste deiner Übungen, zum Beispiel „Push“.',
        knopf('Plan anlegen', neuerPlan, 'haupt'))],
  };
}

export function ansichtPlan(id) {
  const plan = sp.plan(id);
  if (!plan) return null;
  const uebungen = sp.planUebungen(plan);

  const setze = (werte) => {
    sp.speicherePlan({ id, ...werte });
    nav.zeichne();
  };
  // Archivierte Übungen stehen unsichtbar in der Liste, deshalb wird mit dem
  // sichtbaren Nachbarn getauscht und nicht mit dem nächsten Listenplatz.
  const tausche = (a, b) => {
    const ids = [...plan.uebungIds];
    const i = ids.indexOf(a.id);
    const j = ids.indexOf(b.id);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setze({ uebungIds: ids });
  };
  const waehle = async () => {
    const ids = await waehleUebungen(plan.uebungIds);
    if (ids) setze({ uebungIds: ids });
  };

  return {
    titel: plan.name,
    zurueck: '#/plaene',
    inhalt: [
      uebungen.length
        ? h('ol', { class: 'liste' }, uebungen.map((u, i) => h('li', {}, h('div', { class: 'zeile fest' },
          vorschau(u),
          h('span', { class: 'name' }, u.name),
          symbolKnopf('hoch', `${u.name} nach oben`, () => tausche(u, uebungen[i - 1]), { disabled: i === 0 }),
          symbolKnopf('runter', `${u.name} nach unten`, () => tausche(u, uebungen[i + 1]), { disabled: i === uebungen.length - 1 }),
          symbolKnopf('weg', `${u.name} aus dem Plan nehmen`, () => setze({ uebungIds: plan.uebungIds.filter((x) => x !== u.id) }))))))
        : leer('Dieser Plan hat noch keine Übungen.'),
      h('div', { class: 'stapel' },
        knopf('Übungen wählen', waehle, 'haupt voll'),
        knopf('Plan umbenennen', async () => {
          const name = await frageName('Plan umbenennen', plan.name, 'Speichern');
          if (name) setze({ name });
        }, 'voll'),
        knopf('Plan löschen', async () => {
          const ja = await frage('Plan löschen?', `„${plan.name}“ wird gelöscht. Vergangene Trainingstage bleiben erhalten.`, 'Löschen', { gefahr: true });
          if (!ja) return;
          sp.loeschePlan(id);
          nav.gehe('#/plaene');
        }, 'gefahr-text voll')),
    ],
  };
}
