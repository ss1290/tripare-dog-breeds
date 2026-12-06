import { useEffect, useState } from 'react';
import { Image, StyleProp, ImageStyle, View, Text } from 'react-native';
import * as fs from 'expo-file-system/legacy';
import { useCatalog } from './store';
import { usePalette } from './theme';

const directory = fs.cacheDirectory ? fs.cacheDirectory + 'field-guide/' : null;
const diskBudget = 48 * 1024 * 1024;
const fileBudget = 2 * 1024 * 1024;
type Entry = { path: string; bytes: number };
const entries = new Map<string, Entry>();
let bytes = 0;
let opening: Promise<void> | undefined;
let queue = Promise.resolve();
const pending = new Map<string, Promise<string | undefined>>();

async function open() {
  if (!directory) return;
  await fs.makeDirectoryAsync(directory, { intermediates: true });
  const names = await fs.readDirectoryAsync(directory);
  const files: { name: string; path: string; bytes: number; time: number }[] = [];
  for (const name of names) {
    const path = directory + name;
    const info = await fs.getInfoAsync(path);
    if (!info.exists || info.isDirectory) continue;
    if (name.endsWith('.part') || info.size > fileBudget) {
      await fs.deleteAsync(path, { idempotent: true });
      continue;
    }
    files.push({ name, path, bytes: info.size, time: info.modificationTime });
  }
  files.sort((a, b) => a.time - b.time).forEach(file => {
    entries.set(file.name, file);
    bytes += file.bytes;
  });
  await prune(0);
}

async function prune(needed: number) {
  for (const [key, entry] of entries) {
    if (bytes + needed <= diskBudget) break;
    await fs.deleteAsync(entry.path, { idempotent: true });
    entries.delete(key);
    bytes -= entry.bytes;
  }
}

function keyFor(url: string) {
  let first = 2166136261;
  let second = 5381;
  for (let i = 0; i < url.length; i++) {
    first = Math.imul(first ^ url.charCodeAt(i), 16777619);
    second = Math.imul(second, 33) ^ url.charCodeAt(i);
  }
  return (first >>> 0).toString(16) + '-' + (second >>> 0).toString(16);
}

async function photo(url: string, allowDownload: boolean, active: () => boolean): Promise<string | undefined> {
  if (!directory || !url) return;
  opening ??= open().catch(error => {
    opening = undefined;
    throw error;
  });
  await opening;
  const key = keyFor(url);
  const hit = entries.get(key);
  if (hit) {
    const info = await fs.getInfoAsync(hit.path);
    if (info.exists) {
      entries.delete(key);
      entries.set(key, hit);
      return hit.path;
    }
    if (entries.delete(key)) bytes -= hit.bytes;
  }
  if (!allowDownload || !active()) return;
  const operation = async () => {
    if (!active()) return;
    const existing = entries.get(key);
    if (existing) return existing.path;
    if (!directory) return;
    const path = directory + key;
    const temp = path + '.part';
    await prune(fileBudget);
    const task = fs.createDownloadResumable(url, temp, {}, progress => {
      if (progress.totalBytesWritten > fileBudget || progress.totalBytesExpectedToWrite > fileBudget) {
        void task.cancelAsync().catch(() => undefined);
      }
    });
    const timeout = setTimeout(() => void task.cancelAsync().catch(() => undefined), 15_000);
    try {
      const result = await task.downloadAsync();
      const info = await fs.getInfoAsync(temp);
      if (!result || result.status !== 200 || !info.exists || !info.size || info.size > fileBudget) return;
      await fs.moveAsync({ from: temp, to: path });
      entries.set(key, { path, bytes: info.size });
      bytes += info.size;
      return path;
    } finally {
      clearTimeout(timeout);
      await fs.deleteAsync(temp, { idempotent: true }).catch(() => undefined);
    }
  };
  const existing = pending.get(key);
  if (existing) return (await existing) ?? (active() ? photo(url, allowDownload, active) : undefined);
  const work = queue.then(operation).finally(() => pending.delete(key));
  pending.set(key, work);
  queue = work.then(() => undefined, () => undefined);
  return work;
}

export function CachedPhoto({ url, fallback, style, label }: {
  url: string; fallback?: string; style: StyleProp<ImageStyle>; label: string;
}) {
  const online = useCatalog(state => state.online);
  const colors = usePalette();
  const [local, setLocal] = useState<{ url: string; path: string }>();
  useEffect(() => {
    let active = true;
    const choose = async () => {
      const allowDownload = online !== false;
      const primary = await photo(url, false, () => active).catch(() => undefined);
      const secondary = !primary && fallback
        ? await photo(fallback, false, () => active).catch(() => undefined)
        : undefined;
      if (active && (primary || secondary)) setLocal({ url, path: primary || secondary || '' });
      if (primary || !active || !allowDownload) return;
      const path = await photo(url, true, () => active).catch(() => undefined)
        || (fallback && !secondary ? await photo(fallback, true, () => active).catch(() => undefined) : undefined);
      if (active && path) setLocal({ url, path });
    };
    void choose();
    return () => { active = false; };
  }, [url, fallback, online]);
  return local?.url === url ? (
    <Image accessible={!!label} accessibilityLabel={label} source={{ uri: local.path }} style={style}
      resizeMethod="resize" onError={() => setLocal(undefined)} />
  ) : (
    <View accessible={!!label} accessibilityLabel={label ? 'Photo unavailable' : undefined}
      style={[style, { backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ color: colors.muted, fontSize: 21 }} accessibilityElementsHidden>🐾</Text>
    </View>
  );
}
