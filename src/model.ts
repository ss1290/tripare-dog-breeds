export const traitNames = {
  energy: 'Energy', barking: 'Barking', drooling: 'Drooling', grooming: 'Grooming',
  shedding: 'Shedding', trainability: 'Trainability', good_with_dogs: 'Good with dogs',
  exercise_minutes: 'Daily exercise', apartment_friendly: 'Apartment friendly',
  good_with_children: 'Good with children', good_with_strangers: 'Good with strangers',
} as const;
export type Trait = keyof typeof traitNames;
export const traits = Object.keys(traitNames) as Trait[];
export const socialTraits = ['good_with_children', 'good_with_dogs', 'good_with_strangers'] as const;
export type SocialTrait = typeof socialTraits[number];
export const sizes = ['Small', 'Medium', 'Large', 'Giant'] as const;
export const coats = ['short', 'medium', 'long', 'wire'] as const;

export const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
export const string = (value: unknown) => typeof value === 'string' ? value.trim() : '';
export const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : null;
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const strings = (value: unknown) => list(value).map(string).filter(Boolean);
const range = (value: unknown) => ({ min: number(record(value).min), max: number(record(value).max) });
const url = (value: unknown) => /^https?:\/\/[^\s]+$/i.test(string(value)) ? string(value) : '';

function parsePhoto(value: unknown) {
  const img = record(value);
  const attribution = record(img.attribution);
  const thumb = url(img.thumb);
  const medium = url(img.medium);
  const full = url(img.large) || url(img.url);
  return {
    thumb, medium, full,
    author: string(attribution.author), license: string(attribution.license),
    licenseUrl: url(attribution.license_url), source: string(attribution.source),
    sourceUrl: url(attribution.source_url),
  };
}
export type Photo = ReturnType<typeof parsePhoto>;

export function parseBreed(value: unknown) {
  const item = record(value);
  const a = record(item.attributes);
  const id = string(item.id);
  const name = string(a.name);
  if (!id || !name) throw new Error('A breed is missing its ID or name.');
  const group = record(record(item.relationships).group);
  const origin = record(a.origin);
  const coat = record(a.coat);
  const scores = record(a.traits);
  const aliases = strings(a.other_names);
  const maleWeight = range(a.male_weight);
  const femaleWeight = range(a.female_weight);
  const weights = [maleWeight.min, maleWeight.max, femaleWeight.min, femaleWeight.max]
    .filter((weight): weight is number => weight !== null && weight > 0);
  const average = weights.reduce((sum, weight) => sum + weight, 0) / weights.length;
  return {
    id, name, aliases, search: [name, ...aliases].map(normalize),
    description: string(a.description), groupId: string(record(group.data).id),
    life: range(a.life), maleWeight, femaleWeight,
    maleHeight: range(a.male_height), femaleHeight: range(a.female_height),
    size: !weights.length ? '' : average < 10 ? sizes[0] : average < 25 ? sizes[1] : average < 45 ? sizes[2] : sizes[3],
    origin: [origin.country, origin.region, origin.era].map(string).filter(Boolean),
    coat: [string(coat.length).toLowerCase(), string(coat.type).toLowerCase().includes('wire') ? 'wire' : ''].filter(Boolean),
    hypoallergenic: typeof a.hypoallergenic === 'boolean' ? a.hypoallergenic : null,
    clubs: strings(a.recognized_by), temperament: strings(scores.temperament),
    scores: Object.fromEntries(traits.map(key => [key, number(scores[key])])) as Record<Trait, number | null>,
    images: list(a.images).map(parsePhoto).filter(img => img.thumb || img.medium || img.full),
  };
}
export type Breed = ReturnType<typeof parseBreed>;
export type Catalog = { breeds: Record<string, Breed>; groups: Record<string, string>; syncedAt: number };
export function normalize(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}
export type Filters = {
  groups: string[]; sizes: string[]; coats: string[]; allergy: string[]; temperament: string[];
  scores: Partial<Record<SocialTrait, number>>;
};
export const emptyFilters: Filters = { groups: [], sizes: [], coats: [], allergy: [], temperament: [], scores: {} };

export function selectSections(catalog: Catalog, query: string, filters: Filters) {
  const term = normalize(query);
  const sections = new Map<string, Breed[]>();
  const breeds = Object.values(catalog.breeds).sort((a, b) => a.name.localeCompare(b.name));
  for (const breed of breeds) {
    if (term && !breed.search.some(name => name.includes(term))) continue;
    if (filters.groups.length && !filters.groups.includes(breed.groupId)) continue;
    if (filters.sizes.length && !filters.sizes.includes(breed.size)) continue;
    if (filters.coats.length && !filters.coats.some(coat => breed.coat.includes(coat))) continue;
    if (filters.allergy.length && (breed.hypoallergenic === null || !filters.allergy.includes(breed.hypoallergenic ? 'Yes' : 'No'))) continue;
    if (filters.temperament.length && !filters.temperament.some(tag => breed.temperament.includes(tag))) continue;
    if (socialTraits.some(key => (filters.scores[key] ?? 0) > (breed.scores[key] ?? 0))) continue;
    const title = catalog.groups[breed.groupId] || 'Unclassified';
    const section = sections.get(title);
    if (section) section.push(breed);
    else sections.set(title, [breed]);
  }
  return [...sections].map(([title, data]) => ({ title, data })).sort((a, b) => a.title.localeCompare(b.title));
}
