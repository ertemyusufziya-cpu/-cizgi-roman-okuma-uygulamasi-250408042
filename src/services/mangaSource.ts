import { MangaSeries } from '../types/manga';

export const SAMPLE_SERIES: MangaSeries[] = [
  {
    id: 'series-1',
    title: 'Gölgeler Atölyesi',
    author: 'Kenji Sato',
    type: 'Manga',
    direction: 'rtl',
    coverUrl: 'https://picsum.photos/seed/manga-cover-1/400/560',
    synopsis: 'Eski bir basımevinde unutulan eskiz defterlerinin gece yarısı canlanmasını konu alan gizem serisi.',
    chapters: [
      {
        id: 'ch-101',
        number: 1,
        title: '1. Bölüm: İlk Mürekkep',
        pages: [
          { id: 'p-1', pageNumber: 1, imageUrl: 'https://picsum.photos/seed/m1p1/900/1350' },
          { id: 'p-2', pageNumber: 2, imageUrl: 'https://picsum.photos/seed/m1p2/900/1350' },
          { id: 'p-3', pageNumber: 3, imageUrl: 'https://picsum.photos/seed/m1p3/900/1350' },
          { id: 'p-4', pageNumber: 4, imageUrl: 'https://picsum.photos/seed/m1p4/900/1350' },
        ],
      },
      {
        id: 'ch-102',
        number: 2,
        title: '2. Bölüm: Gece Vardiyası',
        pages: [
          { id: 'p-5', pageNumber: 1, imageUrl: 'https://picsum.photos/seed/m2p1/900/1350' },
          { id: 'p-6', pageNumber: 2, imageUrl: 'https://picsum.photos/seed/m2p2/900/1350' },
        ],
      },
    ],
  },
  {
    id: 'series-2',
    title: 'Kuzey Hattı',
    author: 'Mert Arslan',
    type: 'Çizgi Roman',
    direction: 'ltr',
    coverUrl: 'https://picsum.photos/seed/comic-cover-2/400/560',
    synopsis: 'Sisli bir liman şehrinde kaybolan kargo treninin izini süren iki dedektifin hikayesi.',
    chapters: [
      {
        id: 'ch-201',
        number: 1,
        title: 'Sayı 1: İskele 7',
        pages: [
          { id: 'c-1', pageNumber: 1, imageUrl: 'https://picsum.photos/seed/c1p1/900/1350' },
          { id: 'c-2', pageNumber: 2, imageUrl: 'https://picsum.photos/seed/c1p2/900/1350' },
          { id: 'c-3', pageNumber: 3, imageUrl: 'https://picsum.photos/seed/c1p3/900/1350' },
        ],
      },
    ],
  },
];