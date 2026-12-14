export type ReadingDirection = 'rtl' | 'ltr';
export type ReadingMode = 'horizontal' | 'webtoon';
export type SeriesType = 'Manga' | 'Çizgi Roman';

export interface MangaPage {
  id: string;
  pageNumber: number;
  imageUrl: string;
}

export interface Chapter {
  id: string;
  number: number;
  title: string;
  pages: MangaPage[];
}

export interface MangaSeries {
  id: string;
  title: string;
  author: string;
  type: SeriesType;
  direction: ReadingDirection;
  coverUrl: string;
  synopsis: string;
  chapters: Chapter[];
  isCustom?: boolean;
}

export interface ReadingProgress {
  seriesId: string;
  chapterId: string;
  pageIndex: number;
  updatedAt: string;
}