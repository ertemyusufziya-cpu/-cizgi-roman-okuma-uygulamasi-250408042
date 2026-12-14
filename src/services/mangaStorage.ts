import AsyncStorage from '@react-native-async-storage/async-storage';
import { SAMPLE_SERIES } from './mangaSource';
import { MangaSeries, ReadingProgress } from '../types/manga';

const PROGRESS_KEY = '@reading_progress_v1';
const FAVORITES_KEY = '@favorite_series_v1';
const READ_CHAPTERS_KEY = '@read_chapters_v1';
const CUSTOM_SERIES_KEY = '@custom_series_v1';

// 1. Okuma İlerlemesi
export async function saveReadingProgress(progress: ReadingProgress): Promise<void> {
  const raw = await AsyncStorage.getItem(PROGRESS_KEY);
  const map: Record<string, ReadingProgress> = raw ? JSON.parse(raw) : {};
  map[progress.seriesId] = progress;
  await AsyncStorage.setItem(PROGRESS_KEY, JSON.stringify(map));
}

export async function getReadingProgress(seriesId: string): Promise<ReadingProgress | null> {
  const raw = await AsyncStorage.getItem(PROGRESS_KEY);
  if (!raw) return null;
  const map: Record<string, ReadingProgress> = JSON.parse(raw);
  return map[seriesId] ?? null;
}

// 2. Favoriler
export async function getFavoriteIds(): Promise<string[]> {
  const raw = await AsyncStorage.getItem(FAVORITES_KEY);
  return raw ? JSON.parse(raw) : [];
}

export async function toggleFavorite(seriesId: string): Promise<string[]> {
  const current = await getFavoriteIds();
  const updated = current.includes(seriesId)
    ? current.filter(id => id !== seriesId)
    : [...current, seriesId];
  await AsyncStorage.setItem(FAVORITES_KEY, JSON.stringify(updated));
  return updated;
}

// 3. Okunan Bölümler
export async function getReadChapterIds(seriesId: string): Promise<string[]> {
  const raw = await AsyncStorage.getItem(READ_CHAPTERS_KEY);
  const map: Record<string, string[]> = raw ? JSON.parse(raw) : {};
  return map[seriesId] ?? [];
}

export async function markChapterAsRead(seriesId: string, chapterId: string): Promise<string[]> {
  const raw = await AsyncStorage.getItem(READ_CHAPTERS_KEY);
  const map: Record<string, string[]> = raw ? JSON.parse(raw) : {};
  const list = map[seriesId] ?? [];
  if (!list.includes(chapterId)) {
    map[seriesId] = [...list, chapterId];
    await AsyncStorage.setItem(READ_CHAPTERS_KEY, JSON.stringify(map));
  }
  return map[seriesId];
}

export async function toggleChapterRead(seriesId: string, chapterId: string): Promise<string[]> {
  const raw = await AsyncStorage.getItem(READ_CHAPTERS_KEY);
  const map: Record<string, string[]> = raw ? JSON.parse(raw) : {};
  const list = map[seriesId] ?? [];
  map[seriesId] = list.includes(chapterId)
    ? list.filter(id => id !== chapterId)
    : [...list, chapterId];
  await AsyncStorage.setItem(READ_CHAPTERS_KEY, JSON.stringify(map));
  return map[seriesId];
}

// 4. Cihazdan Eklenen Özel Seriler & Uzak Veritabanı (PostgreSQL / MySQL API)
export async function getCustomSeries(): Promise<MangaSeries[]> {
  const raw = await AsyncStorage.getItem(CUSTOM_SERIES_KEY);
  return raw ? JSON.parse(raw) : [];
}

export async function addCustomSeries(newSeries: MangaSeries): Promise<MangaSeries[]> {
  const current = await getCustomSeries();
  const updated = [newSeries, ...current];
  await AsyncStorage.setItem(CUSTOM_SERIES_KEY, JSON.stringify(updated));
  return updated;
}

export async function loadAllSeries(apiBaseUrl?: string): Promise<MangaSeries[]> {
  const custom = await getCustomSeries();
  let remoteSeries: MangaSeries[] = [];

  if (apiBaseUrl) {
    try {
      const [mangaRes, comicRes] = await Promise.all([
        fetch(`${apiBaseUrl}/api/mangas`),
        fetch(`${apiBaseUrl}/api/comics`),
      ]);
      const mangas = await mangaRes.json();
      const comics = await comicRes.json();

      const mappedMangas: MangaSeries[] = mangas.map((m: any) => ({
        id: `db-manga-${m.id}`,
        title: m.title,
        author: m.mangaka,
        type: 'Manga',
        direction: m.reading_direction || 'rtl',
        coverUrl: m.cover_url,
        synopsis: m.synopsis || '',
        chapters: m.chapters || [],
      }));

      const mappedComics: MangaSeries[] = comics.map((c: any) => ({
        id: `db-comic-${c.id}`,
        title: c.title,
        author: c.writer,
        type: 'Çizgi Roman',
        direction: c.reading_direction || 'ltr',
        coverUrl: c.cover_url,
        synopsis: c.synopsis || '',
        chapters: c.issues || [],
      }));

      remoteSeries = [...mappedMangas, ...mappedComics];
    } catch {
      // Sunucu kapalıysa yerel verilere düş
    }
  }

  return [...custom, ...remoteSeries, ...SAMPLE_SERIES];
}