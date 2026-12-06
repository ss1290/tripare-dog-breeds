import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchCatalog } from '../api';
import { emptyFilters, parseBreed, selectSections } from '../model';

const breed = (id: string, name: string, attributes = {}) => ({
  id, attributes: { name, ...attributes }, relationships: { group: { data: { id: 'working' } } },
});
const page = (data: unknown[], last: number, records: number) => ({ data, meta: { pagination: { last, records } } });

test('assembles every page across the six-page assessment dataset', async () => {
  const catalog = await fetchCatalog(async path => {
    if (path.startsWith('/groups')) return page([{ id: 'working', attributes: { name: 'Working' } }], 1, 1);
    const index = Number(new URL('https://example.test' + path).searchParams.get('page[number]')) - 1;
    return page(Array.from({ length: index === 5 ? 43 : 48 }, (_, offset) => {
      const id = String(index * 48 + offset);
      return breed(id, 'Breed ' + id);
    }), 6, 283);
  });
  assert.equal(Object.keys(catalog.breeds).length, 283);
  assert.equal(catalog.breeds['282'].name, 'Breed 282');
  assert.equal(catalog.groups.working, 'Working');
});

test('rejects a failed later page instead of producing a replacement snapshot', async () => {
  await assert.rejects(fetchCatalog(async path => {
    if (path.includes('number%5D=1')) return page([breed('a', 'Akita')], 2, 2);
    throw new Error('Page 2 unavailable');
  }), /Page 2 unavailable/);
});

test('rejects a count mismatch caused by duplicate records across pages', async () => {
  await assert.rejects(fetchCatalog(async path => path.startsWith('/breeds')
    ? page([breed('a', 'Akita')], 2, 2)
    : page([{ id: 'working', attributes: { name: 'Working' } }], 1, 1)), /changed during download/);
});

test('normalizes sparse nested fields and preserves photo credits', () => {
  const result = parseBreed(breed('a', 'Akita', {
    hypoallergenic: 'false', life: { min: '10', max: 14 }, traits: { energy: 0 },
    images: [{ thumb: 'https://example.test/a.webp', attribution: { author: 'A. Smith', license: 'CC BY' } }],
  }));
  assert.equal(result.hypoallergenic, null);
  assert.deepEqual(result.life, { min: null, max: 14 });
  assert.equal(result.scores.energy, 0);
  assert.equal(result.images[0].author, 'A. Smith');
  assert.equal(result.images[0].license, 'CC BY');
});

test('combines alias search, multi-select filters, and inclusive trait thresholds', () => {
  const a = parseBreed(breed('a', 'Akita', {
    other_names: ['Ákita Inu'], male_weight: { min: 30, max: 40 }, coat: { length: 'medium' },
    hypoallergenic: false, traits: { good_with_children: 3, temperament: ['loyal'] },
  }));
  const b = parseBreed(breed('b', 'Other', { other_names: ['Akita Inu'] }));
  const catalog = { breeds: { a, b }, groups: { working: 'Working' }, syncedAt: 0 };
  const sections = selectSections(catalog, 'akita inu', {
    ...emptyFilters, groups: ['working'], sizes: ['Large', 'Giant'], coats: ['medium'],
    allergy: ['No'], temperament: ['loyal'], scores: { good_with_children: 3 },
  });
  assert.deepEqual(sections.map(section => [section.title, section.data.map(item => item.id)]), [['Working', ['a']]]);
});
