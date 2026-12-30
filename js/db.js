// IndexedDB-Schicht. Kennt nur Speicher und Vorgänge, keine Fachregeln.

const NAME = 'trainingslog';
const VERSION = 1;
export const SPEICHER = ['uebungen', 'plaene', 'trainingstage', 'saetze'];
const ALLE = [...SPEICHER, 'einstellungen'];

let verbindung = null;

function oeffne() {
  verbindung ??= new Promise((fertig, fehler) => {
    if (!('indexedDB' in globalThis) || !indexedDB) {
      throw new Error('Dieser Browser stellt keinen Datenspeicher bereit.');
    }
    const anfrage = indexedDB.open(NAME, VERSION);
    anfrage.onupgradeneeded = () => {
      const db = anfrage.result;
      for (const name of SPEICHER) db.createObjectStore(name, { keyPath: 'id' });
      db.createObjectStore('einstellungen', { keyPath: 'id' });
    };
    anfrage.onsuccess = () => {
      const db = anfrage.result;
      db.onversionchange = () => {
        db.close();
        verbindung = null;
      };
      db.onclose = () => {
        verbindung = null;
      };
      fertig(db);
    };
    anfrage.onerror = () => fehler(anfrage.error);
    anfrage.onblocked = () => fehler(new Error('Die Datenbank ist in einem anderen Fenster gesperrt.'));
  }).catch((e) => {
    verbindung = null;
    throw e;
  });
  return verbindung;
}

async function vorgang(namen, modus, arbeit) {
  const db = await oeffne();
  return new Promise((fertig, fehler) => {
    const tx = db.transaction(namen, modus);
    const ergebnis = arbeit(tx);
    tx.oncomplete = () => fertig(ergebnis);
    tx.onabort = () => fehler(tx.error ?? new Error('Der Speichervorgang wurde abgebrochen.'));
  });
}

/** iOS kappt die Verbindung gelegentlich im Hintergrund: einmal neu öffnen und wiederholen. */
async function mitWiederholung(namen, modus, arbeit) {
  try {
    return await vorgang(namen, modus, arbeit);
  } catch (e) {
    if (e?.name !== 'InvalidStateError' && e?.name !== 'UnknownError') throw e;
    verbindung = null;
    return vorgang(namen, modus, arbeit);
  }
}

export async function ladeAlles() {
  const anfragen = await mitWiederholung(ALLE, 'readonly', (tx) =>
    Object.fromEntries(ALLE.map((name) => [name, tx.objectStore(name).getAll()])),
  );
  return Object.fromEntries(ALLE.map((name) => [name, anfragen[name].result]));
}

/** ops: [{ speicher, setze: objekt } | { speicher, loesche: id }], alles in einer Transaktion. */
export function schreibe(ops) {
  const namen = [...new Set(ops.map((o) => o.speicher))];
  return mitWiederholung(namen, 'readwrite', (tx) => {
    for (const o of ops) {
      if (o.setze) tx.objectStore(o.speicher).put(o.setze);
      else tx.objectStore(o.speicher).delete(o.loesche);
    }
  });
}

/** Ersetzt den gesamten Bestand in einer Transaktion: ganz oder gar nicht. */
export function ersetzeAlles(daten, einstellungen) {
  return mitWiederholung(ALLE, 'readwrite', (tx) => {
    for (const name of SPEICHER) {
      const speicher = tx.objectStore(name);
      speicher.clear();
      for (const eintrag of daten[name]) speicher.put(eintrag);
    }
    tx.objectStore('einstellungen').put({ id: 'app', ...einstellungen });
  });
}
