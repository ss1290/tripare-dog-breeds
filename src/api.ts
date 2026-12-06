import { Catalog, number, parseBreed, record, string } from './model';

const base = (process.env.EXPO_PUBLIC_DOG_API || 'https://dogapi.dog/api/v2').replace(/\/$/, '');
class HttpError extends Error {
  constructor(readonly status: number) { super('Dog API returned HTTP ' + status); }
}

async function request(path: string): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(base + path, { signal: controller.signal });
      if (!response.ok) throw new HttpError(response.status);
      return await response.json();
    } catch (error) {
      if (attempt >= 2 || (error instanceof HttpError && error.status < 500 && error.status !== 429)) throw error;
    } finally {
      clearTimeout(timer);
    }
    await new Promise(resolve => setTimeout(resolve, 350 * 2 ** attempt + Math.random() * 100));
  }
}

export async function fetchCatalog(get = request): Promise<Catalog> {
  const breeds: Catalog['breeds'] = Object.create(null);
  const groups: Catalog['groups'] = Object.create(null);
  for (const endpoint of ['breeds', 'groups'] as const) {
    const path = '/' + endpoint + '?page%5Bnumber%5D=';
    const pagePath = (page: number) => path + page + (endpoint === 'breeds' ? '&page%5Bsize%5D=48' : '');
    const first = record(await get(pagePath(1)));
    const pagination = record(record(first.meta).pagination);
    const last = number(pagination.last) ?? 1;
    if (!Number.isInteger(last) || last < 1 || last > 100) throw new Error('Unexpected pagination.');
    const add = (value: unknown) => {
      const { data } = record(value);
      if (!Array.isArray(data) || !data.length) throw new Error('The API returned an empty catalog page.');
      for (const item of data) {
        if (endpoint === 'breeds') {
          const breed = parseBreed(item);
          breeds[breed.id] = breed;
        } else {
          const row = record(item);
          const id = string(row.id);
          const name = string(record(row.attributes).name);
          if (!id || !name) throw new Error('Invalid group record.');
          groups[id] = name;
        }
      }
    };
    add(first);
    for (let page = 2; page <= last; page += 3) {
      const results = await Promise.all(
        Array.from({ length: Math.min(3, last - page + 1) }, (_, offset) => get(pagePath(page + offset))),
      );
      results.forEach(add);
    }
    const expected = number(pagination.records);
    if (expected !== null && Object.keys(endpoint === 'breeds' ? breeds : groups).length !== expected) {
      throw new Error('The catalog changed during download. Try refreshing again.');
    }
  }
  return { breeds, groups, syncedAt: Date.now() };
}

export async function fetchBreed(id: string) {
  const breed = parseBreed(record(await request('/breeds/' + encodeURIComponent(id))).data);
  if (breed.id !== id) throw new Error('Unexpected breed ID.');
  return breed;
}
