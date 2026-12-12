import { describe, expect, it } from 'vitest';
import { conceptsFromSheets, mergeConcepts, slug } from '../src/sheet';
import { conceptToBabel, conceptToClassic } from '../src/build';
import type { ConceptBundle } from '../src/babel';
import { HELPER_LABELS } from '../src/sheet';

const L = ['hu', 'en', 'de', 'fr', 'es', 'it', 'pl'];
const head = (expr: string, helper?: string, perLang = true) => [
  ...L.map((l) => `${expr} – ${l}`),
  ...(helper ? (perLang ? L.map((l) => `${helper} – ${l}`) : [helper]) : []),
];

describe('feladványtáblázat beolvasása', () => {
  it('közös rendező, üres nyelv kimarad', () => {
    const r = conceptsFromSheets('t.xlsx', [
      { sheet: 'Film', data: [head('Cím', 'Rendező', false), ['A cápa', 'Jaws', null, '', 'Tiburón', null, null, 'Steven Spielberg']] },
    ]);
    expect(r.issues).toEqual([]);
    expect(r.concepts[0]).toMatchObject({ id: 'movie_jaws', category: 'MOVIE', helper: { type: 'director', value: 'Steven Spielberg' } });
    expect(Object.keys(r.concepts[0]!.variants)).toEqual(['hu', 'en', 'es']);
  });

  it('nyelvenkénti helper a változatba kerül; hiányzó helper figyelmeztet', () => {
    const r = conceptsFromSheets('t.xlsx', [
      {
        sheet: 'Ország',
        data: [head('Ország', 'Kontinens'), ['Japán', 'Japan', null, null, null, null, null, 'Ázsia', null]],
      },
    ]);
    const c = r.concepts[0]!;
    expect(c.variants.hu).toEqual({ text: 'Japán', helperValue: 'Ázsia' });
    expect(c.variants.en).toEqual({ text: 'Japan' });
    expect(r.issues).toEqual([]);
    expect(r.origins).toEqual(['t.xlsx / Ország / 2. sor']);
  });

  it('üres sor kimarad, ismeretlen fül figyelmeztet, rendező nélküli film hiba', () => {
    const r = conceptsFromSheets('t.xlsx', [
      { sheet: 'Film', data: [head('Cím', 'Rendező', false), [], ['A cápa', null, null, null, null, null, null, null]] },
      { sheet: 'Egyéb', data: [['x']] },
    ]);
    expect(r.rows).toBe(1);
    expect(r.issues.map((i) => `${i.severity}:${i.message}`).sort()).toEqual(['error:Hiányzik a rendező', 'warning:Ismeretlen fül, kimarad']);
  });

  it('két fájl azonos fogalma egyesül, eltérő szöveg figyelmeztet', () => {
    const a = conceptsFromSheets('a', [{ sheet: 'Szólás', data: [head('Szólás'), ['Ki korán kel, aranyat lel', 'The early bird catches the worm']] }]);
    const b = conceptsFromSheets('b', [
      { sheet: 'Szólás', data: [head('Szólás'), ['Ki korán kel', 'The early bird catches the worm', 'Morgenstund hat Gold im Mund']] },
    ]);
    const m = mergeConcepts([a, b]);
    expect(m.concepts).toHaveLength(1);
    expect(m.concepts[0]!.variants.de?.text).toBe('Morgenstund hat Gold im Mund');
    expect(m.concepts[0]!.variants.hu?.text).toBe('Ki korán kel, aranyat lel');
    expect(m.issues).toHaveLength(1);
    expect(m.issues[0]!.where).toBe('b / Szólás / 2. sor');
    expect(m.origins).toEqual({ [m.concepts[0]!.id]: 'a / Szólás / 2. sor' });
  });

  it('azonosító: ékezet és aposztróf nélkül', () => {
    expect(slug("Don't look a gift horse in the mouth")).toBe('dont_look_a_gift_horse_in');
    expect(slug('Kolumbusz Kristóf')).toBe('kolumbusz_kristof');
  });

  it('a játékos a saját nyelvén kapja a nyelvenkénti helpert', () => {
    const r = conceptsFromSheets('t', [
      {
        sheet: 'Híres ember',
        data: [head('Név', 'Foglalkozás'), ['Kolumbusz Kristóf', 'Christopher Columbus', null, null, null, null, 'Krzysztof Kolumb', 'Felfedező', 'Explorer', null, null, null, null, 'Odkrywca']],
      },
    ]);
    const bundle: ConceptBundle = { contentVersion: 't', helperLabels: HELPER_LABELS, concepts: r.concepts };
    const c = r.concepts[0]!;
    expect(conceptToClassic(bundle, c, 'pl')?.helper).toEqual({ label: 'Zawód', value: 'Odkrywca' });
    const p = conceptToBabel(bundle, c, 'pl', 'own')!;
    expect(p.localHelpers?.hu).toEqual({ label: 'Foglalkozás', value: 'Felfedező' });
    expect(p.localHelpers?.en).toEqual({ label: 'Occupation', value: 'Explorer' });
  });
});
