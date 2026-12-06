import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { fetchBreed, fetchCatalog } from './api';
import { Breed, Catalog, record } from './model';

const catalogKey = '@field-guide/catalog-v1';
const detailKey = (id: string) => '@field-guide/detail-v1/' + id;
const freshFor = 15 * 60 * 1000;
type State = {
  catalog: Catalog | null; details: Record<string, Breed>;
  ready: boolean; online: boolean | null; syncing: boolean; error: string;
};
export const useCatalog = create<State>(() => ({
  catalog: null, details: {}, ready: false, online: null, syncing: false, error: '',
}));
let hydration: Promise<void> | undefined;
let syncing: Promise<void> | undefined;

export function hydrate() {
  hydration ??= (async () => {
    try {
      const value = await AsyncStorage.getItem(catalogKey);
      if (value) {
        const cached: unknown = JSON.parse(value);
        const data = record(cached);
        if (!Object.keys(record(data.breeds)).length || !Object.keys(record(data.groups)).length ||
            typeof data.syncedAt !== 'number') throw new Error('Invalid catalog snapshot.');
        useCatalog.setState({ catalog: data as Catalog });
      }
    } catch {
      useCatalog.setState({ error: 'The saved catalog could not be opened.' });
    } finally {
      useCatalog.setState({ ready: true });
    }
  })();
  return hydration;
}

export async function sync(force = false) {
  await hydrate();
  const { catalog, online } = useCatalog.getState();
  if (syncing) return syncing;
  if (online === false || (!force && catalog && Date.now() - catalog.syncedAt < freshFor)) return;
  useCatalog.setState({ syncing: true, error: '' });
  syncing = (async () => {
    try {
      const next = await fetchCatalog();
      await AsyncStorage.setItem(catalogKey, JSON.stringify(next));
      useCatalog.setState({ catalog: next, details: {} });
    } catch {
      useCatalog.setState({ error: 'Could not sync the catalog. Pull down to retry.' });
    } finally {
      syncing = undefined;
      useCatalog.setState({ syncing: false });
    }
  })();
  return syncing;
}

const pendingDetails = new Map<string, Promise<void>>();
export function refreshBreed(id: string) {
  const inFlight = pendingDetails.get(id);
  if (inFlight) return inFlight;
  const run = (async () => {
    const key = detailKey(id);
    const snapshot = useCatalog.getState().catalog;
    const publish = (breed: Breed) => {
      if (useCatalog.getState().catalog === snapshot) {
        useCatalog.setState(state => ({ details: { ...state.details, [id]: breed } }));
      }
    };
    const raw = await AsyncStorage.getItem(key).catch(() => null);
    if (raw) {
      try {
        const saved = record(JSON.parse(raw));
        const breed = record(saved.breed);
        if (typeof saved.at === 'number' && saved.at >= (snapshot?.syncedAt ?? 0) && breed.id === id) {
          publish(breed as Breed);
          if (Date.now() - saved.at < freshFor) return;
        }
      } catch {
        // A damaged optional detail entry can be replaced by the next refresh.
      }
    }
    if (useCatalog.getState().online === false) return;
    const at = Date.now();
    const breed = await fetchBreed(id);
    publish(breed);
    await AsyncStorage.setItem(key, JSON.stringify({ at, breed }));
  })().finally(() => pendingDetails.delete(id));
  pendingDetails.set(id, run);
  return run;
}
