import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAuth } from 'firebase/auth';
import './firebase';
import { Chapter, MangaSeries, ReadingProgress } from '../types/manga';
import { fetchAllSeriesFromCloud } from './firestoreService';

const PROGRESS_KEY = '@manga_reader_progress_v1';
const FAVORITES_KEY = '@manga_reader_favorites_v1';
const READ_CHAPTERS_KEY = '@manga_reader_read_chapters_v1';
const CUSTOM_SERIES_KEY = '@manga_reader_custom_series_v1';
const EXTRA_CHAPTERS_KEY = '@manga_reader_extra_chapters_v1';

const SERIES_CACHE_TTL_MS = 90 * 1000;
let cachedCloudSeries: MangaSeries[] | null = null;
let cachedCombinedSeries: MangaSeries[] | null = null;
let cachedSeriesAt = 0;

export function invalidateSeriesCache(): void {
  cachedCombinedSeries = null;
  cachedSeriesAt = 0;
}

function getActiveUserScope(): string {
  try {
    const uid = getAuth().currentUser?.uid;
    return uid && uid.trim().length > 0 ? uid.trim() : 'guest';
  } catch {
    return 'guest';
  }
}

function getUserScopedKey(baseKey: string): string {
  return `${baseKey}:${getActiveUserScope()}`;
}

export async function getReadingProgress(
  seriesId: string,
): Promise<ReadingProgress | null> {
  try {
    const key = getUserScopedKey(PROGRESS_KEY);
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    const map: Record<string, ReadingProgress> = JSON.parse(raw);
    return map[seriesId] ?? null;
  } catch {
    return null;
  }
}

export async function getAllReadingProgress(): Promise<
  Record<string, ReadingProgress>
> {
  try {
    const key = getUserScopedKey(PROGRESS_KEY);
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export async function saveReadingProgress(
  progress: ReadingProgress,
): Promise<void> {
  try {
    const key = getUserScopedKey(PROGRESS_KEY);
    const raw = await AsyncStorage.getItem(key);
    const map: Record<string, ReadingProgress> = raw ? JSON.parse(raw) : {};
    map[progress.seriesId] = progress;
    await AsyncStorage.setItem(key, JSON.stringify(map));
  } catch {
    // Depolama hatası sessizce yoksayılır
  }
}

export async function getFavoriteIds(): Promise<string[]> {
  try {
    const key = getUserScopedKey(FAVORITES_KEY);
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return [];
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list) ? (list as string[]) : [];
  } catch {
    return [];
  }
}

export async function toggleFavorite(seriesId: string): Promise<string[]> {
  try {
    const key = getUserScopedKey(FAVORITES_KEY);
    const raw = await AsyncStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    const current = Array.isArray(parsed) ? (parsed as string[]) : [];
    const exists = current.includes(seriesId);
    const updated = exists
      ? current.filter(id => id !== seriesId)
      : [...current, seriesId];
    await AsyncStorage.setItem(key, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
}

export async function getReadChapterIds(seriesId: string): Promise<string[]> {
  try {
    const key = getUserScopedKey(READ_CHAPTERS_KEY);
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return [];
    const map: Record<string, string[]> = JSON.parse(raw);
    return Array.isArray(map[seriesId]) ? map[seriesId] : [];
  } catch {
    return [];
  }
}

export async function markChapterAsRead(
  seriesId: string,
  chapterId: string,
): Promise<string[]> {
  try {
    const key = getUserScopedKey(READ_CHAPTERS_KEY);
    const raw = await AsyncStorage.getItem(key);
    const map: Record<string, string[]> = raw ? JSON.parse(raw) : {};
    const current = Array.isArray(map[seriesId]) ? map[seriesId] : [];
    if (current.includes(chapterId)) {
      return current;
    }
    const updated = [...current, chapterId];
    map[seriesId] = updated;
    await AsyncStorage.setItem(key, JSON.stringify(map));
    return updated;
  } catch {
    return [chapterId];
  }
}

export async function toggleChapterRead(
  seriesId: string,
  chapterId: string,
): Promise<string[]> {
  try {
    const key = getUserScopedKey(READ_CHAPTERS_KEY);
    const raw = await AsyncStorage.getItem(key);
    const map: Record<string, string[]> = raw ? JSON.parse(raw) : {};
    const current = Array.isArray(map[seriesId]) ? map[seriesId] : [];
    const exists = current.includes(chapterId);
    const updated = exists
      ? current.filter(id => id !== chapterId)
      : [...current, chapterId];
    map[seriesId] = updated;
    await AsyncStorage.setItem(key, JSON.stringify(map));
    return updated;
  } catch {
    return [];
  }
}

export async function getCustomSeries(): Promise<MangaSeries[]> {
  try {
    const raw = await AsyncStorage.getItem(CUSTOM_SERIES_KEY);
    if (!raw) return [];
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list) ? (list as MangaSeries[]) : [];
  } catch {
    return [];
  }
}

export async function addCustomSeries(
  series: MangaSeries,
): Promise<MangaSeries[]> {
  try {
    const current = await getCustomSeries();
    const updated = [series, ...current];
    await AsyncStorage.setItem(CUSTOM_SERIES_KEY, JSON.stringify(updated));
    invalidateSeriesCache();
    return updated;
  } catch {
    return [series];
  }
}

export async function deleteCustomSeries(
  seriesId: string,
): Promise<MangaSeries[]> {
  try {
    const current = await getCustomSeries();
    const updated = current.filter(s => s.id !== seriesId);
    await AsyncStorage.setItem(CUSTOM_SERIES_KEY, JSON.stringify(updated));
    invalidateSeriesCache();
    return updated;
  } catch {
    return [];
  }
}

export async function getExtraChapters(seriesId: string): Promise<Chapter[]> {
  try {
    const raw = await AsyncStorage.getItem(EXTRA_CHAPTERS_KEY);
    if (!raw) return [];
    const map: Record<string, Chapter[]> = JSON.parse(raw);
    return Array.isArray(map[seriesId]) ? map[seriesId] : [];
  } catch {
    return [];
  }
}

export async function addChapterToSeries(
  seriesId: string,
  chapter: Chapter,
): Promise<Chapter[]> {
  try {
    const raw = await AsyncStorage.getItem(EXTRA_CHAPTERS_KEY);
    const map: Record<string, Chapter[]> = raw ? JSON.parse(raw) : {};
    const existing = Array.isArray(map[seriesId]) ? map[seriesId] : [];
    const updated = [...existing, chapter];
    map[seriesId] = updated;
    await AsyncStorage.setItem(EXTRA_CHAPTERS_KEY, JSON.stringify(map));
    return updated;
  } catch {
    return [chapter];
  }
}

export async function loadAllSeries(
  forceRefresh = false,
): Promise<MangaSeries[]> {
  const isCacheFresh =
    !forceRefresh &&
    cachedCombinedSeries !== null &&
    Date.now() - cachedSeriesAt < SERIES_CACHE_TTL_MS;

  if (isCacheFresh && cachedCombinedSeries) {
    return cachedCombinedSeries;
  }

  const customSeries = await getCustomSeries();
  try {
    const cloudSeries = await fetchAllSeriesFromCloud();
    cachedCloudSeries = cloudSeries;
    cachedCombinedSeries = [...customSeries, ...cloudSeries];
    cachedSeriesAt = Date.now();
    return cachedCombinedSeries;
  } catch {
    if (cachedCloudSeries) {
      cachedCombinedSeries = [...customSeries, ...cachedCloudSeries];
      return cachedCombinedSeries;
    }
    return customSeries;
  }
}
