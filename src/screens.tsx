import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, FlatList, Linking, Modal, Pressable, ScrollView, SectionList,
  StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { Routes } from '../App';
import { CachedPhoto } from './images';
import {
  Breed, coats, emptyFilters, Filters, Photo, selectSections, sizes, socialTraits, traitNames, traits,
} from './model';
import { refreshBreed, sync, useCatalog } from './store';
import { usePalette } from './theme';

function Button({ title, onPress, selected }: { title: string; onPress: () => void; selected?: boolean }) {
  const c = usePalette();
  return (
    <Pressable accessibilityRole="button" accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress} style={({ pressed }) => [styles.button, {
        backgroundColor: selected ? c.accent : c.tint, opacity: pressed ? 0.7 : 1,
      }]}>
      <Text style={{ color: selected ? c.onAccent : c.accent, fontWeight: '700' }}>{title}</Text>
    </Pressable>
  );
}

function FilterSheet({ values, close, apply, groups, temperament }: {
  values: Filters; close: () => void; apply: (value: Filters) => void;
  groups: Record<string, string>; temperament: string[];
}) {
  const c = usePalette();
  const [draft, setDraft] = useState(values);
  type Key = Exclude<keyof Filters, 'scores'>;
  const fields: { key: Key; label: string; options: [string, string][] }[] = [
    { key: 'groups', label: 'Breed group', options: Object.entries(groups).sort((a, b) => a[1].localeCompare(b[1])) },
    { key: 'sizes', label: 'Size', options: sizes.map(item => [item, item]) },
    { key: 'coats', label: 'Coat', options: coats.map(item => [item, item]) },
    { key: 'allergy', label: 'Hypoallergenic', options: [['Yes', 'Yes'], ['No', 'No']] },
    { key: 'temperament', label: 'Temperament', options: temperament.map(item => [item, item]) },
  ];
  const toggle = (key: Key, value: string) => setDraft(previous => ({
    ...previous,
    [key]: previous[key].includes(value) ? previous[key].filter(item => item !== value) : [...previous[key], value],
  }));
  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <SafeAreaView style={[styles.fill, { backgroundColor: c.bg }]}>
        <View style={styles.sheetHeader}>
          <Text accessibilityRole="header" style={[styles.heading, { color: c.ink }]}>Filters</Text>
          <Button title="Close" onPress={close} />
        </View>
        <ScrollView contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled">
          {fields.map(({ key, label, options }) => (
            <View key={key} style={styles.filterField}>
              <Text accessibilityRole="header" style={[styles.subhead, { color: c.ink }]}>{label}</Text>
              <View style={styles.wrap}>
                {options.map(([id, name]) => (
                  <Button key={id} title={name} selected={draft[key].includes(id)} onPress={() => toggle(key, id)} />
                ))}
              </View>
            </View>
          ))}
          <Text accessibilityRole="header" style={[styles.subhead, { color: c.ink }]}>Minimum trait scores</Text>
          {socialTraits.map(trait => (
            <View key={trait} style={styles.filterField}>
              <Text style={{ color: c.muted }}>{traitNames[trait]}</Text>
              <View style={styles.wrap}>
                {[0, 1, 2, 3, 4, 5].map(score => (
                  <Button key={score} title={score ? String(score) + '+' : 'Any'}
                    selected={(draft.scores[trait] ?? 0) === score}
                    onPress={() => setDraft(current => ({ ...current, scores: { ...current.scores, [trait]: score } }))} />
                ))}
              </View>
            </View>
          ))}
        </ScrollView>
        <View style={[styles.sheetHeader, { borderTopWidth: 1, borderColor: c.line }]}>
          <Button title="Reset" onPress={() => setDraft(emptyFilters)} />
          <Button title="Show breeds" selected onPress={() => apply(draft)} />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

function SyncStatus() {
  const c = usePalette();
  const online = useCatalog(state => state.online);
  const syncedAt = useCatalog(state => state.catalog?.syncedAt);
  const syncing = useCatalog(state => state.syncing);
  const error = useCatalog(state => state.error);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const minutes = syncedAt ? Math.max(0, Math.floor((now - syncedAt) / 60_000)) : 0;
  const hours = Math.floor(minutes / 60);
  const freshness = syncedAt ? 'Last synced ' + (
    minutes < 1 ? 'just now' : minutes < 60 ? minutes + (minutes === 1 ? ' minute ago' : ' minutes ago')
      : hours + (hours === 1 ? ' hour ago' : ' hours ago')
  ) : 'Catalog has yet to sync';
  const warning = online === false || !!error;
  return (
    <View style={[styles.status, { backgroundColor: warning ? c.warning : c.tint }]} accessibilityLiveRegion="polite">
      <Text style={{ color: warning ? c.warningText : c.accent, fontSize: 12, fontWeight: '700' }}>
        {[online === false ? syncedAt ? 'Offline · Saved catalog' : 'Offline' : '', syncing ? 'Syncing…' : freshness]
          .filter(Boolean).join('  ·  ')}
      </Text>
      {!!error && <Text style={{ color: c.warningText, marginTop: 3 }}>{error}</Text>}
    </View>
  );
}

const Row = memo(function Row({ breed, open }: { breed: Breed; open: (breed: Breed) => void }) {
  const c = usePalette();
  const image = breed.images[0];
  const subtitle = [breed.size, breed.origin[0]].filter(Boolean).join('  ·  ');
  return (
    <Pressable accessibilityRole="button" onPress={() => open(breed)}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.tint : c.panel, borderColor: c.line }]}>
      <CachedPhoto url={image?.thumb || ''} style={styles.thumb} label="" />
      <View style={styles.fill}>
        <Text numberOfLines={2} style={[styles.rowName, { color: c.ink }]}>{breed.name}</Text>
        {!!subtitle && <Text numberOfLines={1} style={{ color: c.muted, fontSize: 13 }}>{subtitle}</Text>}
      </View>
      <Text importantForAccessibility="no" style={{ color: c.accent, fontSize: 25 }}>›</Text>
    </Pressable>
  );
});

export function Explorer({ navigation }: NativeStackScreenProps<Routes, 'Explorer'>) {
  const c = usePalette();
  const catalog = useCatalog(state => state.catalog);
  const ready = useCatalog(state => state.ready);
  const online = useCatalog(state => state.online);
  const syncing = useCatalog(state => state.syncing);
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState(emptyFilters);
  const [showFilters, setShowFilters] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input), 220);
    return () => clearTimeout(timer);
  }, [input]);
  const sections = useMemo(() => catalog ? selectSections(catalog, query, filters) : [], [catalog, query, filters]);
  const temperament = useMemo(() => catalog
    ? [...new Set(Object.values(catalog.breeds).flatMap(breed => breed.temperament))].sort()
    : [], [catalog]);
  const count = sections.reduce((total, section) => total + section.data.length, 0);
  const filterCount = Object.values(filters).reduce((sum, value) => sum + (
    Array.isArray(value) ? value.length : Object.values(value).filter(Boolean).length
  ), 0);
  const open = useCallback((breed: Breed) => navigation.navigate('Details', { id: breed.id, name: breed.name }), [navigation]);
  const renderRow = useCallback(({ item }: { item: Breed }) => <Row breed={item} open={open} />, [open]);
  const busy = !ready || syncing;
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: c.bg }]}>
      <View style={styles.masthead}>
        <Text style={[styles.kicker, { color: c.accent }]}>FIELD GUIDE</Text>
        <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>Dog breeds</Text>
        <SyncStatus />
        {!!catalog && (
          <View style={styles.searchRow}>
            <TextInput accessibilityLabel="Search breed names and aliases" value={input} onChangeText={setInput}
              placeholder="Search breeds" placeholderTextColor={c.muted} returnKeyType="search"
              autoCorrect={false} style={[styles.input, { backgroundColor: c.panel, borderColor: c.line, color: c.ink }]} />
            <Button title={filterCount ? 'Filters (' + filterCount + ')' : 'Filters'} onPress={() => setShowFilters(true)} />
          </View>
        )}
        {!!catalog && <Text style={{ color: c.muted, fontSize: 13 }}>{count} of {Object.keys(catalog.breeds).length} breeds</Text>}
      </View>
      <SectionList sections={sections} keyExtractor={item => item.id} renderItem={renderRow}
        contentContainerStyle={styles.list} stickySectionHeadersEnabled keyboardShouldPersistTaps="handled"
        initialNumToRender={8} maxToRenderPerBatch={8} windowSize={5}
        refreshing={syncing && !!catalog} onRefresh={() => void sync(true)}
        renderSectionHeader={({ section }) => (
          <Text accessibilityRole="header" style={[styles.section, { color: c.accent, backgroundColor: c.bg }]}>{section.title}</Text>
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            {busy && !catalog ? <ActivityIndicator color={c.accent} accessibilityLabel="Loading breeds" /> : (
              <>
                <Text style={[styles.subhead, { color: c.ink }]}>
                  {catalog ? 'No matching breeds' : online === false ? 'Connect to download the catalog' : 'The catalog is unavailable'}
                </Text>
                {catalog ? <Button title="Clear search and filters" onPress={() => { setInput(''); setQuery(''); setFilters(emptyFilters); }} />
                  : online !== false && <Button title="Retry download" onPress={() => void sync(true)} />}
              </>
            )}
          </View>
        } />
      {showFilters && catalog && (
        <FilterSheet values={filters} groups={catalog.groups} temperament={temperament}
          close={() => setShowFilters(false)} apply={value => { setFilters(value); setShowFilters(false); }} />
      )}
    </SafeAreaView>
  );
}

function RangeValue(range: Breed['life'], unit: string) {
  if (range.min === null && range.max === null) return 'Unavailable';
  const number = range.min === null ? 'Up to ' + range.max :
    range.max === null ? 'From ' + range.min :
    range.min === range.max ? String(range.min) : range.min + '–' + range.max;
  return number + ' ' + unit;
}

function Fact({ label, value }: { label: string; value: string }) {
  const c = usePalette();
  return (
    <View style={[styles.fact, { borderColor: c.line }]}>
      <Text style={{ color: c.muted }}>{label}</Text>
      <Text style={{ color: c.ink, fontWeight: '700' }}>{value || 'Unavailable'}</Text>
    </View>
  );
}

function Credit({ title, url }: { title: string; url: string }) {
  const c = usePalette();
  const [failed, setFailed] = useState(false);
  return (
    <View>
      <Text accessibilityRole={url ? 'link' : undefined} style={{ color: url ? c.accent : c.muted, paddingVertical: 4 }}
        onPress={url ? () => void Linking.openURL(url).catch(() => setFailed(true)) : undefined}>{title}</Text>
      {failed && <Text style={{ color: c.warningText }}>Could not open the link.</Text>}
    </View>
  );
}

function Gallery({ images, name }: { images: Photo[]; name: string }) {
  const c = usePalette();
  const { width } = useWindowDimensions();
  if (!images.length) return <Text style={[styles.empty, { color: c.muted }]}>No photos available.</Text>;
  return (
    <FlatList data={images} horizontal pagingEnabled initialNumToRender={1} maxToRenderPerBatch={2} windowSize={3}
      showsHorizontalScrollIndicator={false} keyExtractor={(_, index) => String(index)}
      getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
      renderItem={({ item, index }) => (
        <ScrollView style={{ width }} contentContainerStyle={styles.detailContent}>
          <CachedPhoto url={item.medium || item.thumb || item.full} fallback={item.thumb}
            style={styles.galleryImage} label={name + ', photo ' + (index + 1)} />
          <Text style={[styles.kicker, { color: c.accent }]}>PHOTO {index + 1} / {images.length}</Text>
          <Text style={{ color: c.ink }}>{item.author || 'Author unlisted'}</Text>
          <Credit title={item.license || 'License unlisted'} url={item.licenseUrl} />
          <Credit title={item.source ? item.source.replace(/_/g, ' ') : 'Photo source'} url={item.sourceUrl} />
        </ScrollView>
      )} />
  );
}

const tabs = ['Overview', 'Traits', 'Gallery'] as const;
export function Details({ route }: NativeStackScreenProps<Routes, 'Details'>) {
  const c = usePalette();
  const id = route.params.id;
  const base = useCatalog(state => state.catalog?.breeds[id]);
  const detail = useCatalog(state => state.details[id]);
  const online = useCatalog(state => state.online);
  const breed = detail ?? base;
  const [tab, setTab] = useState<typeof tabs[number]>('Overview');
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setError(false);
    void refreshBreed(id).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [id, online]);
  if (!breed) return <Text style={[styles.empty, { color: c.muted }]}>This breed is unavailable.</Text>;
  return (
    <SafeAreaView edges={['bottom']} style={[styles.fill, { backgroundColor: c.bg }]}>
      <View style={[styles.tabBar, { borderColor: c.line }]}>
        {tabs.map(item => <Button key={item} title={item} selected={item === tab} onPress={() => setTab(item)} />)}
      </View>
      {error && <Text style={[styles.status, { color: c.warningText, backgroundColor: c.warning }]}>
        Could not refresh details. Showing saved information.
      </Text>}
      {tab === 'Gallery' ? <Gallery images={breed.images} name={breed.name} /> : (
        <ScrollView key={tab} contentContainerStyle={styles.detailContent}>
          {tab === 'Overview' ? (
            <>
              <CachedPhoto url={breed.images[0]?.medium || breed.images[0]?.thumb || ''}
                fallback={breed.images[0]?.thumb} style={styles.heroImage} label={breed.name} />
              <Text accessibilityRole="header" style={[styles.heading, { color: c.ink }]}>{breed.name}</Text>
              <Text style={[styles.description, { color: c.ink }]}>{breed.description || 'Description unavailable.'}</Text>
              <Fact label="Life span" value={RangeValue(breed.life, 'years')} />
              <Fact label="Male weight" value={RangeValue(breed.maleWeight, 'kg')} />
              <Fact label="Female weight" value={RangeValue(breed.femaleWeight, 'kg')} />
              <Fact label="Male height" value={RangeValue(breed.maleHeight, 'cm')} />
              <Fact label="Female height" value={RangeValue(breed.femaleHeight, 'cm')} />
              <Fact label="Origin" value={breed.origin.join(' · ')} />
              <Fact label="Other names" value={breed.aliases.join(', ')} />
              <Fact label="Recognized by" value={breed.clubs.join(', ')} />
            </>
          ) : (
            <>
              <Text accessibilityRole="header" style={[styles.heading, { color: c.ink }]}>Temperament</Text>
              <View style={styles.wrap}>
                {breed.temperament.length ? breed.temperament.map((tag, index) => (
                  <Text key={tag + index} style={[styles.tag, { color: c.accent, backgroundColor: c.tint }]}>{tag}</Text>
                )) : <Text style={{ color: c.muted }}>Unavailable</Text>}
              </View>
              {traits.map(key => {
                const score = breed.scores[key];
                const exercise = key === 'exercise_minutes';
                const max = exercise ? 120 : 5;
                const fraction = Math.max(0, Math.min(100, (score ?? 0) / max * 100));
                const caption = score === null ? 'Unavailable' : exercise ? score + ' min' : score + ' / 5';
                return (
                  <View key={key} accessible accessibilityLabel={traitNames[key] + ', ' + caption} style={styles.trait}>
                    <View style={styles.traitLabel}>
                      <Text style={{ color: c.ink }}>{traitNames[key]}</Text>
                      <Text style={{ color: c.muted }}>{caption}</Text>
                    </View>
                    <View style={[styles.track, { backgroundColor: c.tint }]}>
                      <View style={[styles.track, { width: `${fraction}%`, backgroundColor: c.accent }]} />
                    </View>
                  </View>
                );
              })}
            </>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  masthead: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, gap: 9 },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 2.1 },
  title: { fontSize: 43, fontFamily: 'serif', fontWeight: '700', letterSpacing: -1.4 },
  heading: { fontSize: 29, fontFamily: 'serif', fontWeight: '700' },
  subhead: { fontSize: 17, fontWeight: '700' },
  status: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 48, fontSize: 16 },
  button: { paddingHorizontal: 13, paddingVertical: 10, minHeight: 44, borderRadius: 11, justifyContent: 'center' },
  list: { paddingHorizontal: 20, paddingBottom: 20, flexGrow: 1 },
  section: { paddingVertical: 10, fontSize: 15, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 7, minHeight: 76, padding: 8, paddingRight: 14, gap: 12, borderRadius: 13, borderWidth: 1 },
  rowName: { fontSize: 16, fontWeight: '700', marginBottom: 3 },
  thumb: { width: 57, height: 57, borderRadius: 8 },
  empty: { padding: 26, alignItems: 'center', gap: 14 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 },
  sheetBody: { padding: 16, paddingBottom: 28, gap: 18 },
  filterField: { gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  tabBar: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 10, borderBottomWidth: 1 },
  detailContent: { padding: 18, gap: 10, paddingBottom: 26 },
  description: { fontSize: 16, lineHeight: 24 },
  heroImage: { height: 200, width: '100%', borderRadius: 14 },
  galleryImage: { height: 280, width: '100%', borderRadius: 14 },
  fact: { paddingVertical: 10, gap: 4, borderBottomWidth: 1 },
  tag: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 12, overflow: 'hidden' },
  trait: { paddingVertical: 5, gap: 6 },
  traitLabel: { flexDirection: 'row', justifyContent: 'space-between' },
  track: { height: 7, borderRadius: 8 },
});
