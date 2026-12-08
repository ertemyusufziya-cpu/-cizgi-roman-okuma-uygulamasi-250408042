import AsyncStorage from '@react-native-async-storage/async-storage';
import { ReadingProgress } from '../types/manga';

const STORAGE_KEY = '@reading_progress_v1';

export async function saveReadingProgress(progress: ReadingProgress): Promise<void> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  const map: Record<string, ReadingProgress> = raw ? JSON.parse(raw) : {};
  map[progress.seriesId] = progress;
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(map));
}

export async function getReadingProgress(seriesId: string): Promise<ReadingProgress | null> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return null;
  }
  const map: Record<string, ReadingProgress> = JSON.parse(raw);
  return map[seriesId] ?? null;
}