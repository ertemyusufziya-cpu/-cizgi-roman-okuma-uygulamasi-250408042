export type ReadingDirection = 'rtl' | 'ltr'; // rtl: Sağdan Sola (Manga), ltr: Soldan Sola/Sağa (Çizgi Roman)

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
  type: 'Manga' | 'Çizgi Roman';
  direction: ReadingDirection;
  coverUrl: string;
  synopsis: string;
  chapters: Chapter[];
}

export interface ReadingProgress {
  seriesId: string;
  chapterId: string;
  pageIndex: number;
  updatedAt: string;
}