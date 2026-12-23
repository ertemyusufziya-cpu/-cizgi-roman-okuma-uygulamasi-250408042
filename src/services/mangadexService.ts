import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { invalidateSeriesCache } from './mangaStorage';
import { GOOGLE_BOOKS_API_KEY as ENV_GOOGLE_BOOKS_API_KEY } from '@env';

const MANGADEX_HEADERS = {
  'User-Agent': 'MangaComicReader/1.0',
};

const GOOGLE_BOOKS_API_KEY = (ENV_GOOGLE_BOOKS_API_KEY || '').trim();

const GOOGLE_COOLDOWN_MS = 2 * 60 * 1000;
let googleQuotaCooldownUntil = 0;

export type OnlineSource = 'mangadex' | 'google' | 'openlibrary';

export interface OnlineSearchResult {
  externalId: string;
  source: OnlineSource;
  title: string;
  author: string;
  publisher: string;
  coverUrl: string;
  synopsis: string;
  languages: string[];
  hasChapters: boolean;
  readableChapterCount: number;
  previewUrl?: string;
}

export interface SearchResponse {
  results: OnlineSearchResult[];
  notice?: string;
}

export interface ImportProgress {
  current: number;
  total: number;
  message: string;
}

export interface ImportResult {
  id: string;
  title: string;
  chaptersImported: number;
  totalAvailable: number;
  firstChapter: number | null;
  lastChapter: number | null;
  externalOnly: boolean;
  alreadyExists: boolean;
  updatedExisting?: boolean;
}

interface ChapterCandidate {
  id: string;
  title: string;
}

interface OrderedChapterGroup {
  chapterNumber: number;
  candidates: ChapterCandidate[];
}

interface MangaDexRelationship {
  type?: string;
  attributes?: {
    name?: string;
    fileName?: string;
  };
}

interface MangaDexChapterRaw {
  id: string;
  attributes?: {
    chapter?: string | null;
    title?: string | null;
    translatedLanguage?: string;
    externalUrl?: string | null;
    pages?: number;
  };
}

interface MangaDexItemRaw {
  id: string;
  attributes?: {
    title?: Record<string, string>;
    altTitles?: Array<Record<string, string>>;
    description?: Record<string, string>;
    availableTranslatedLanguages?: string[];
  };
  relationships?: MangaDexRelationship[];
}

interface OpenLibraryDoc {
  key?: string;
  title?: string;
  author_name?: string[];
  publisher?: string[];
  cover_i?: number;
  language?: string[];
  first_publish_year?: number;
}

interface FetchWithRetryConfig {
  retries?: number;
  timeoutMs?: number;
  retryOn429?: boolean;
}

const sleep = (ms: number): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, ms));

function normalizeHttpUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return undefined;
  return trimmed.replace(/^http:\/\//i, 'https://');
}

function appendOfficialSourceLink(
  rawSynopsis: string,
  label: string,
  url?: string,
): string {
  const cleanBase = String(rawSynopsis || '').trim();
  if (!url) return cleanBase;
  if (/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/.test(cleanBase)) {
    return cleanBase;
  }
  const linkBlock = `---\n**Resmi Kaynak:** [${label}](${url})`;
  return cleanBase ? `${cleanBase}\n\n${linkBlock}` : linkBlock;
}

async function fetchWithRetry(
  url: string,
  options: RequestInit = {},
  config: FetchWithRetryConfig = {},
): Promise<Response> {
  const { retries = 2, timeoutMs = 12000, retryOn429 = true } = config;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timeoutId);

      if (res.status === 429 && retryOn429 && attempt < retries) {
        const retryAfterSec = parseInt(
          res.headers.get('retry-after') || '2',
          10,
        );
        await sleep(Math.min(Math.max(retryAfterSec, 1), 4) * 1000);
        continue;
      }
      if (res.status >= 500 && attempt < retries) {
        await sleep(900 * (attempt + 1));
        continue;
      }
      return res;
    } catch (err) {
      clearTimeout(timeoutId);
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      if (attempt === retries) {
        throw isTimeout
          ? new Error('Bağlantı zaman aşımına uğradı.')
          : err;
      }
      await sleep(700 * (attempt + 1));
    }
  }
  throw new Error('İstek zaman aşımına uğradı.');
}

export function cleanSynopsisPreview(raw: string): string {
  if (!raw) return '';
  return String(raw)
    .split(/\r?\n-{3,}\r?\n/)[0]
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/\*\*/g, '')
    .trim();
}

function detectExternalSourceLabel(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('mangaplus.shueisha')) return 'MANGA Plus';
  if (lower.includes('viz.com')) return 'VIZ Media';
  if (lower.includes('kmanga.kodansha')) return 'K Manga';
  if (lower.includes('webtoons.com')) return 'WEBTOON';
  return 'Resmi Kaynak';
}

async function searchOpenLibraryFallback(
  trimmed: string,
): Promise<OnlineSearchResult[]> {
  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(
    trimmed,
  )}&limit=15&fields=key,title,author_name,publisher,cover_i,language,first_publish_year`;

  const response = await fetchWithRetry(
    url,
    { headers: { Accept: 'application/json' } },
    { retries: 1, timeoutMs: 8000, retryOn429: false },
  );
  if (!response.ok) {
    throw new Error(`Open Library yanıt vermedi (HTTP ${response.status}).`);
  }

  const data = await response.json();
  const docs: OpenLibraryDoc[] = Array.isArray(data.docs) ? data.docs : [];

  const mapped: OnlineSearchResult[] = [];
  for (const docItem of docs) {
    const rawLangs = Array.isArray(docItem.language) ? docItem.language : [];
    const normalizedLangs: string[] = [];
    if (rawLangs.includes('tur')) normalizedLangs.push('tr');
    if (rawLangs.includes('eng')) normalizedLangs.push('en');

    // Dil bilgisi varsa TR/EN filtrele; yoksa sonuç kaybetmemek için EN kabul et
    if (rawLangs.length > 0 && normalizedLangs.length === 0) {
      continue;
    }

    const rawKey = typeof docItem.key === 'string' ? docItem.key.trim() : '';
    const safeKey = String(rawKey || docItem.title || Math.random()).replace(
      /[^a-zA-Z0-9_-]/g,
      '_',
    );
    const workPath = rawKey
      ? rawKey.startsWith('/')
        ? rawKey
        : `/${rawKey}`
      : '';
    const previewUrl = workPath
      ? `https://openlibrary.org${workPath}`
      : undefined;

    const coverUrl = docItem.cover_i
      ? `https://covers.openlibrary.org/b/id/${docItem.cover_i}-M.jpg`
      : 'https://picsum.photos/400/560';

    const yearText = docItem.first_publish_year
      ? `İlk yayın yılı: ${docItem.first_publish_year}. `
      : '';

    mapped.push({
      externalId: `ol_${safeKey}`,
      source: 'openlibrary',
      title: String(docItem.title || 'İsimsiz Eser').slice(0, 190),
      author: String(
        Array.isArray(docItem.author_name) && docItem.author_name.length > 0
          ? docItem.author_name.slice(0, 2).join(', ')
          : 'Bilinmeyen Yazar',
      ).slice(0, 140),
      publisher: String(
        Array.isArray(docItem.publisher) && docItem.publisher.length > 0
          ? docItem.publisher[0]
          : 'Open Library',
      ).slice(0, 110),
      coverUrl,
      synopsis: `${yearText}Open Library kataloğundan getirildi.`,
      languages: normalizedLangs.length > 0 ? normalizedLangs : ['en'],
      hasChapters: false,
      readableChapterCount: 0,
      previewUrl,
    });
  }

  return mapped.slice(0, 12);
}

export async function searchOnlineSeries(
  q: string,
  source: 'mangadex' | 'google',
): Promise<SearchResponse> {
  const trimmed = q.trim();
  if (!trimmed) return { results: [] };

  if (source === 'google') {
    let googleErrorDetail = '';

    if (Date.now() < googleQuotaCooldownUntil) {
      googleErrorDetail = 'HTTP 429 (Google Books kotası kısa süreli beklemede)';
    } else {
      const keyParam = GOOGLE_BOOKS_API_KEY
        ? `&key=${encodeURIComponent(GOOGLE_BOOKS_API_KEY)}`
        : '';
      const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(
        trimmed,
      )}&maxResults=15&printType=books${keyParam}`;

      try {
        const response = await fetchWithRetry(
          url,
          { headers: { Accept: 'application/json' } },
          { retries: 0, timeoutMs: 6000, retryOn429: false },
        );

        if (response.ok) {
          const data = await response.json();
          const items = Array.isArray(data.items) ? data.items : [];
          const filtered = items
            .filter((item: any) => {
              const lang = String(item.volumeInfo?.language || '').toLowerCase();
              return lang === 'en' || lang === 'tr';
            })
            .map((item: any): OnlineSearchResult => {
              const info = item.volumeInfo || {};
              const rawCover =
                info.imageLinks?.thumbnail ||
                info.imageLinks?.smallThumbnail ||
                '';
              const langCode = String(info.language || 'en').toLowerCase();
              const previewUrl =
                normalizeHttpUrl(info.previewLink) ||
                normalizeHttpUrl(info.infoLink) ||
                normalizeHttpUrl(info.canonicalVolumeLink);

              return {
                externalId: String(item.id),
                source: 'google',
                title: String(info.title || 'İsimsiz Eser').slice(0, 190),
                author: String(
                  Array.isArray(info.authors)
                    ? info.authors.join(', ')
                    : 'Bilinmeyen Yazar',
                ).slice(0, 140),
                publisher: String(info.publisher || 'Bilinmeyen Yayınevi').slice(
                  0,
                  110,
                ),
                coverUrl:
                  rawCover.replace(/^http:\/\//i, 'https://') ||
                  'https://picsum.photos/400/560',
                synopsis: cleanSynopsisPreview(info.description || ''),
                languages: [langCode],
                hasChapters: false,
                readableChapterCount: 0,
                previewUrl,
              };
            });

          return { results: filtered };
        }

        let apiReason = '';
        try {
          const errJson = await response.json();
          apiReason = String(errJson?.error?.message || '').trim();
        } catch {
          // Gövde JSON değilse durum kodu kullanılır
        }

        if (response.status === 429) {
          googleQuotaCooldownUntil = Date.now() + GOOGLE_COOLDOWN_MS;
        }

        googleErrorDetail =
          response.status === 429
            ? 'HTTP 429 (Google Books anonim istek kotası doldu)'
            : response.status === 403
            ? `HTTP 403 (API anahtarı veya kota sınırı${apiReason ? `: ${apiReason}` : ''})`
            : `HTTP ${response.status}${apiReason ? `: ${apiReason}` : ''}`;
      } catch (err) {
        googleErrorDetail =
          err instanceof Error ? err.message : 'Ağ bağlantısı hatası';
      }
    }

    // Google Books yanıt vermediğinde beklemeden Open Library yedek araması
    try {
      const fallbackResults = await searchOpenLibraryFallback(trimmed);
      return {
        results: fallbackResults,
        notice: `Google Books kullanılamadı (${googleErrorDetail}). Sonuçlar otomatik olarak Open Library üzerinden getirildi.`,
      };
    } catch (fallbackErr) {
      const fbMsg =
        fallbackErr instanceof Error ? fallbackErr.message : 'Bilinmeyen hata';
      throw new Error(
        `Google Books: ${googleErrorDetail}\nYedek (Open Library): ${fbMsg}`,
      );
    }
  }

  const dexUrl = `https://api.mangadex.org/manga?title=${encodeURIComponent(
    trimmed,
  )}&limit=16&includes[]=cover_art&includes[]=author&availableTranslatedLanguage[]=en&availableTranslatedLanguage[]=tr&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica&order[relevance]=desc`;

  const dexRes = await fetchWithRetry(
    dexUrl,
    { headers: MANGADEX_HEADERS },
    { retries: 2, timeoutMs: 10000, retryOn429: true },
  );
  if (!dexRes.ok) {
    throw new Error(`MangaDex arama servisi yanıt vermedi (HTTP ${dexRes.status}).`);
  }
  const dexData = await dexRes.json();
  const rawList: MangaDexItemRaw[] = Array.isArray(dexData.data)
    ? dexData.data
    : [];

  const baseItems: Array<
    Omit<OnlineSearchResult, 'hasChapters' | 'readableChapterCount'>
  > = rawList
    .map(item => {
      const attrs = item.attributes || {};
      const availLangs = Array.isArray(attrs.availableTranslatedLanguages)
        ? attrs.availableTranslatedLanguages
        : [];
      const supportedLangs = availLangs.filter(l => l === 'en' || l === 'tr');
      if (supportedLangs.length === 0) return null;

      const titleObj = attrs.title || {};
      const altTitles = Array.isArray(attrs.altTitles) ? attrs.altTitles : [];
      const enAlt = altTitles.find(alt => Boolean(alt.en))?.en;
      const trAlt = altTitles.find(alt => Boolean(alt.tr))?.tr;

      const primaryTitle = String(
        titleObj.tr ||
          titleObj.en ||
          trAlt ||
          enAlt ||
          Object.values(titleObj)[0] ||
          'İsimsiz Manga',
      ).slice(0, 190);

      const descObj = attrs.description || {};
      const synopsis = String(
        descObj.tr || descObj.en || Object.values(descObj)[0] || '',
      ).trim();

      const authorRel = (item.relationships || []).find(
        r => r.type === 'author',
      );
      const author = String(authorRel?.attributes?.name || 'MangaDex').slice(
        0,
        140,
      );

      const coverRel = (item.relationships || []).find(
        r => r.type === 'cover_art',
      );
      const fileName = coverRel?.attributes?.fileName;
      const coverUrl = fileName
        ? `https://uploads.mangadex.org/covers/${item.id}/${fileName}.256.jpg`
        : 'https://picsum.photos/400/560';

      return {
        externalId: item.id,
        source: 'mangadex' as const,
        title: primaryTitle,
        author,
        publisher: 'MangaDex',
        coverUrl,
        synopsis,
        languages: supportedLangs,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .slice(0, 8);

  const checkedResults: OnlineSearchResult[] = [];
  for (let i = 0; i < baseItems.length; i += 4) {
    const batch = baseItems.slice(i, i + 4);
    const batchChecked = await Promise.all(
      batch.map(async (entry): Promise<OnlineSearchResult> => {
        try {
          const feedUrl = `https://api.mangadex.org/manga/${encodeURIComponent(
            entry.externalId,
          )}/feed?translatedLanguage[]=tr&translatedLanguage[]=en&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica&order[chapter]=asc&limit=500`;
          const feedRes = await fetchWithRetry(
            feedUrl,
            { headers: MANGADEX_HEADERS },
            { retries: 1, timeoutMs: 8000, retryOn429: false },
          );
          if (!feedRes.ok) {
            return { ...entry, hasChapters: true, readableChapterCount: -1 };
          }
          const feedJson = await feedRes.json();
          const feedData: MangaDexChapterRaw[] = Array.isArray(feedJson.data)
            ? feedJson.data
            : [];
          const readable = feedData.filter(
            c => !c.attributes?.externalUrl && (c.attributes?.pages || 0) > 0,
          );
          const uniqueNums = new Set(
            readable.map(c => c.attributes?.chapter || c.id),
          );
          return {
            ...entry,
            hasChapters: uniqueNums.size > 0,
            readableChapterCount: uniqueNums.size,
          };
        } catch {
          return { ...entry, hasChapters: true, readableChapterCount: -1 };
        }
      }),
    );
    checkedResults.push(...batchChecked);
    if (i + 4 < baseItems.length) {
      await sleep(200);
    }
  }

  checkedResults.sort((a, b) => {
    const aHas = a.readableChapterCount !== 0 ? 1 : 0;
    const bHas = b.readableChapterCount !== 0 ? 1 : 0;
    if (aHas !== bHas) return bHas - aHas;
    return b.languages.length - a.languages.length;
  });

  return { results: checkedResults };
}

async function fetchOrderedMangaDexChapters(dexId: string): Promise<{
  orderedChapters: OrderedChapterGroup[];
  firstExternalUrl: string | null;
}> {
  const allRaw: MangaDexChapterRaw[] = [];
  let offset = 0;
  const pageLimit = 500;
  let total = 1;

  while (offset < total) {
    const url = `https://api.mangadex.org/manga/${encodeURIComponent(
      dexId,
    )}/feed?translatedLanguage[]=tr&translatedLanguage[]=en&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica&order[chapter]=asc&limit=${pageLimit}&offset=${offset}`;
    const res = await fetchWithRetry(
      url,
      { headers: MANGADEX_HEADERS },
      { retries: 2, timeoutMs: 15000, retryOn429: true },
    );
    if (!res.ok) break;

    const json = await res.json();
    const batch: MangaDexChapterRaw[] = Array.isArray(json.data)
      ? json.data
      : [];
    allRaw.push(...batch);
    total = typeof json.total === 'number' ? json.total : allRaw.length;
    offset += pageLimit;
    if (batch.length === 0) break;
  }

  const firstExternalUrl =
    allRaw.find(c => Boolean(c.attributes?.externalUrl))?.attributes
      ?.externalUrl || null;

  const validChapters = allRaw.filter(
    c => !c.attributes?.externalUrl && (c.attributes?.pages || 0) > 0,
  );

  const groupedMap = new Map<
    string,
    {
      chNum: number | null;
      candidates: Array<{
        raw: MangaDexChapterRaw;
        lang: string;
        langScore: number;
        pagesCount: number;
      }>;
    }
  >();

  for (const ch of validChapters) {
    const rawChStr = ch.attributes?.chapter;
    const parsedNum =
      rawChStr !== null &&
      rawChStr !== undefined &&
      String(rawChStr).trim() !== ''
        ? parseFloat(String(rawChStr))
        : null;
    const hasNumeric = parsedNum !== null && !Number.isNaN(parsedNum);
    const key = hasNumeric ? `num-${parsedNum}` : `id-${ch.id}`;

    const lang = ch.attributes?.translatedLanguage || 'en';
    const langScore = lang === 'tr' ? 2 : 1;
    const pagesCount = ch.attributes?.pages || 0;

    if (!groupedMap.has(key)) {
      groupedMap.set(key, {
        chNum: hasNumeric ? parsedNum : null,
        candidates: [],
      });
    }

    groupedMap.get(key)!.candidates.push({
      raw: ch,
      lang,
      langScore,
      pagesCount,
    });
  }

  const ordered = Array.from(groupedMap.values());
  ordered.sort((a, b) => {
    if (a.chNum === null && b.chNum === null) return 0;
    if (a.chNum === null) return 1;
    if (b.chNum === null) return -1;
    return a.chNum - b.chNum;
  });

  let maxAssigned = ordered.reduce(
    (max, item) => (item.chNum !== null && item.chNum > max ? item.chNum : max),
    0,
  );

  const orderedChapters: OrderedChapterGroup[] = ordered.map(item => {
    const finalNumber = item.chNum !== null ? item.chNum : ++maxAssigned;
    item.candidates.sort((a, b) => {
      if (b.langScore !== a.langScore) return b.langScore - a.langScore;
      return b.pagesCount - a.pagesCount;
    });

    return {
      chapterNumber: finalNumber,
      candidates: item.candidates.map(cand => {
        const langTag = cand.lang === 'tr' ? 'TR' : 'EN';
        const rawTitle = String(cand.raw.attributes?.title || '').trim();
        const displayTitle = rawTitle
          ? `${finalNumber}. Bölüm [${langTag}] - ${rawTitle}`
          : `${finalNumber}. Bölüm [${langTag}]`;
        return {
          id: cand.raw.id,
          title: displayTitle.slice(0, 190),
        };
      }),
    };
  });

  return { orderedChapters, firstExternalUrl };
}

async function findExistingSeriesId(
  externalId: string,
  title: string,
): Promise<string | null> {
  const seriesCol = collection(db, 'series');

  const byExternal = await getDocs(
    query(seriesCol, where('externalId', '==', externalId), limit(1)),
  );
  if (!byExternal.empty) return byExternal.docs[0].id;

  const byTitle = await getDocs(
    query(seriesCol, where('title', '==', title), limit(1)),
  );
  if (!byTitle.empty) return byTitle.docs[0].id;

  return null;
}

export async function importSeriesToFirestore(params: {
  item: OnlineSearchResult;
  targetType: 'manga' | 'comic';
  maxChapters: number;
  downloadAll: boolean;
  onProgress?: (progress: ImportProgress) => void;
}): Promise<ImportResult> {
  const { item, targetType, maxChapters, downloadAll, onProgress } = params;
  const title = String(item.title || 'İsimsiz Seri').slice(0, 190);
  const author = String(item.author || 'Bilinmeyen Yazar').slice(0, 140);
  const coverUrl = item.coverUrl || 'https://picsum.photos/400/560';

  if (item.source === 'google' || item.source === 'openlibrary') {
    const sourceLabel =
      item.source === 'openlibrary' ? 'Open Library' : 'Google Books';
    const fallbackNote = `${sourceLabel} kataloğundan getirildi.`;
    const finalSynopsis = appendOfficialSourceLink(
      item.synopsis || fallbackNote,
      sourceLabel,
      item.previewUrl,
    );

    const existingId = await findExistingSeriesId(item.externalId, title);
    if (existingId) {
      let updatedExisting = false;
      if (item.previewUrl) {
        try {
          const existingRef = doc(db, 'series', existingId);
          const existingSnap = await getDoc(existingRef);
          const existingData = existingSnap.data() || {};
          const existingSynopsis = String(existingData.synopsis || '');
          const hasLinkInSynopsis =
            /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/.test(existingSynopsis);
          const hasPreviewField =
            typeof existingData.previewUrl === 'string' &&
            existingData.previewUrl.trim().length > 0;

          if (!hasPreviewField || !hasLinkInSynopsis) {
            const patch: Record<string, unknown> = {
              previewUrl: item.previewUrl,
              externalUrl: item.previewUrl,
            };
            if (item.source === 'openlibrary') {
              patch.openLibraryUrl = item.previewUrl;
            } else {
              patch.infoLink = item.previewUrl;
            }
            if (!hasLinkInSynopsis) {
              patch.synopsis = appendOfficialSourceLink(
                existingSynopsis || fallbackNote,
                sourceLabel,
                item.previewUrl,
              );
            }
            await updateDoc(existingRef, patch);
            invalidateSeriesCache();
            updatedExisting = true;
          }
        } catch {
          // Güncelleme yapılamazsa mevcut kayıt korunur
        }
      }

      return {
        id: existingId,
        title,
        chaptersImported: 0,
        totalAvailable: 0,
        firstChapter: null,
        lastChapter: null,
        externalOnly: true,
        alreadyExists: !updatedExisting,
        updatedExisting,
      };
    }

    const docPayload: Record<string, unknown> = {
      title,
      author,
      publisher: item.publisher || 'Bilinmeyen Yayınevi',
      type: targetType === 'comic' ? 'Çizgi Roman' : 'Manga',
      direction: targetType === 'comic' ? 'ltr' : 'rtl',
      coverUrl,
      synopsis: finalSynopsis,
      source: item.source,
      externalId: item.externalId,
      languages: item.languages,
      createdAt: serverTimestamp(),
    };

    if (item.previewUrl) {
      docPayload.previewUrl = item.previewUrl;
      docPayload.externalUrl = item.previewUrl;
      if (item.source === 'openlibrary') {
        docPayload.openLibraryUrl = item.previewUrl;
      } else {
        docPayload.infoLink = item.previewUrl;
      }
    }

    const ref = await addDoc(collection(db, 'series'), docPayload);
    invalidateSeriesCache();

    return {
      id: ref.id,
      title,
      chaptersImported: 0,
      totalAvailable: 0,
      firstChapter: null,
      lastChapter: null,
      externalOnly: true,
      alreadyExists: false,
    };
  }

  onProgress?.({ current: 0, total: 0, message: 'Bölüm listesi alınıyor...' });
  const { orderedChapters, firstExternalUrl } =
    await fetchOrderedMangaDexChapters(item.externalId);

  let finalSynopsis = item.synopsis || '';
  if (firstExternalUrl && orderedChapters.length === 0) {
    const label = detectExternalSourceLabel(firstExternalUrl);
    finalSynopsis = appendOfficialSourceLink(
      finalSynopsis || 'Resmi harici platformda yayınlanmaktadır.',
      label,
      firstExternalUrl,
    );
  }

  let seriesId = await findExistingSeriesId(item.externalId, title);
  const alreadyExists = Boolean(seriesId);

  if (!seriesId) {
    const docPayload: Record<string, unknown> = {
      title,
      author,
      type: 'Manga',
      direction: 'rtl',
      coverUrl,
      synopsis: finalSynopsis,
      source: 'mangadex',
      externalId: item.externalId,
      languages: item.languages,
      createdAt: serverTimestamp(),
    };
    if (firstExternalUrl && orderedChapters.length === 0) {
      docPayload.previewUrl = firstExternalUrl;
      docPayload.externalUrl = firstExternalUrl;
    }
    const ref = await addDoc(collection(db, 'series'), docPayload);
    seriesId = ref.id;
    invalidateSeriesCache();
  }

  if (orderedChapters.length === 0) {
    return {
      id: seriesId,
      title,
      chaptersImported: 0,
      totalAvailable: 0,
      firstChapter: null,
      lastChapter: null,
      externalOnly: true,
      alreadyExists,
    };
  }

  const existingSnap = await getDocs(
    collection(db, 'series', seriesId, 'chapters'),
  );
  const existingNumbers = new Set<number>(
    existingSnap.docs.map(d => Number(d.data().number)),
  );

  const missingChapters = orderedChapters.filter(
    ch => !existingNumbers.has(Number(ch.chapterNumber)),
  );

  const chaptersToDownload =
    downloadAll || !maxChapters || maxChapters <= 0
      ? missingChapters
      : missingChapters.slice(0, maxChapters);

  let importedCount = 0;
  const downloadedNumbers: number[] = [];

  for (let i = 0; i < chaptersToDownload.length; i++) {
    const chGroup = chaptersToDownload[i];
    onProgress?.({
      current: i + 1,
      total: chaptersToDownload.length,
      message: `${i + 1}/${chaptersToDownload.length} indiriliyor (Bölüm ${chGroup.chapterNumber})...`,
    });

    for (const candidate of chGroup.candidates) {
      const atHomeRes = await fetchWithRetry(
        `https://api.mangadex.org/at-home/server/${encodeURIComponent(
          candidate.id,
        )}`,
        { headers: MANGADEX_HEADERS },
        { retries: 2, timeoutMs: 15000, retryOn429: true },
      );

      await sleep(1550);

      if (!atHomeRes.ok) continue;

      const atHomeData = await atHomeRes.json();
      const baseUrl: string = atHomeData.baseUrl || '';
      const hash: string = atHomeData.chapter?.hash || '';

      const dataSaverFiles: string[] = Array.isArray(
        atHomeData.chapter?.dataSaver,
      )
        ? atHomeData.chapter.dataSaver
        : [];
      const fullDataFiles: string[] = Array.isArray(atHomeData.chapter?.data)
        ? atHomeData.chapter.data
        : [];

      const useDataSaver = dataSaverFiles.length > 0;
      const files = useDataSaver ? dataSaverFiles : fullDataFiles;
      const qualityPath = useDataSaver ? 'data-saver' : 'data';

      if (!baseUrl || !hash || files.length === 0) continue;

      const pages = files.map((fileName, p) => ({
        id: `${candidate.id}-p-${p + 1}`,
        pageNumber: p + 1,
        imageUrl: `${baseUrl}/${qualityPath}/${hash}/${fileName}`,
      }));

      await addDoc(collection(db, 'series', seriesId, 'chapters'), {
        number: chGroup.chapterNumber,
        title: candidate.title,
        pages,
        createdAt: serverTimestamp(),
      });

      importedCount++;
      downloadedNumbers.push(chGroup.chapterNumber);
      break;
    }
  }

  if (importedCount > 0) {
    invalidateSeriesCache();
  }

  return {
    id: seriesId,
    title,
    chaptersImported: importedCount,
    totalAvailable: orderedChapters.length,
    firstChapter: downloadedNumbers.length > 0 ? downloadedNumbers[0] : null,
    lastChapter:
      downloadedNumbers.length > 0
        ? downloadedNumbers[downloadedNumbers.length - 1]
        : null,
    externalOnly: false,
    alreadyExists: alreadyExists && importedCount === 0,
  };
}
