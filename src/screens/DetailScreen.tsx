import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  LayoutChangeEvent,
  Linking,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import CommentsSection, { FormMeasureFn } from '../components/CommentsSection';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/AppNavigator';
import {
  addChapterToSeries,
  getExtraChapters,
  getFavoriteIds,
  getReadChapterIds,
  getReadingProgress,
  toggleChapterRead,
  toggleFavorite,
} from '../services/mangaStorage';
import { Chapter, ReadingProgress } from '../types/manga';

type Props = NativeStackScreenProps<RootStackParamList, 'Detail'>;

interface ExternalLinkInfo {
  label: string;
  url: string;
}

interface MeasurableView {
  measureInWindow?: (
    callback: (x: number, y: number, width: number, height: number) => void,
  ) => void;
}

function readOptionalUrl(obj: unknown, keys: string[]): string | null {
  if (!obj || typeof obj !== 'object') return null;
  const record = obj as Record<string, unknown>;
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && /^https?:\/\//i.test(value.trim())) {
      return value.trim();
    }
  }
  return null;
}

function getExternalButtonLabel(label: string, url: string): string {
  const lowerUrl = url.toLowerCase();
  const lowerLabel = label.toLowerCase();
  if (lowerUrl.includes('books.google.') || lowerLabel.includes('google books')) {
    return 'Google Books Önizlemesini Aç ↗';
  }
  if (lowerUrl.includes('openlibrary.org') || lowerLabel.includes('open library')) {
    return 'Open Library Önizlemesini Aç ↗';
  }
  return `Resmi Kaynakta Aç (${label}) ↗`;
}

function extractExternalLink(
  series: unknown,
  rawSynopsis: string,
): ExternalLinkInfo | null {
  const directUrl = readOptionalUrl(series, [
    'previewUrl',
    'externalUrl',
    'infoLink',
    'sourceUrl',
    'openLibraryUrl',
  ]);
  if (directUrl) {
    return {
      label: directUrl.toLowerCase().includes('openlibrary.org')
        ? 'Open Library'
        : directUrl.toLowerCase().includes('books.google.')
        ? 'Google Books'
        : 'Kaynak',
      url: directUrl,
    };
  }

  const mdMatch = rawSynopsis.match(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/);
  if (mdMatch) {
    return { label: mdMatch[1], url: mdMatch[2] };
  }

  const rawUrlMatch = rawSynopsis.match(/https?:\/\/[^\s)]+/i);
  if (rawUrlMatch) {
    const url = rawUrlMatch[0];
    return {
      label: url.toLowerCase().includes('openlibrary.org')
        ? 'Open Library'
        : url.toLowerCase().includes('books.google.')
        ? 'Google Books'
        : 'Kaynak',
      url,
    };
  }

  return null;
}

export default function DetailScreen({ route, navigation }: Props) {
  const { series } = route.params;
  const { user, isAdmin } = useAuth();
  const userKey = user?.uid ?? 'guest';
  const prevUserKeyRef = useRef(userKey);

  const [chapters, setChapters] = useState<Chapter[]>(series.chapters || []);
  const [progress, setProgress] = useState<ReadingProgress | null>(null);
  const [isFavorite, setIsFavorite] = useState(false);
  const [readChapters, setReadChapters] = useState<string[]>([]);
  const [synopsisExpanded, setSynopsisExpanded] = useState(false);

  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [containerHeight, setContainerHeight] = useState(0);

  const containerRef = useRef<MeasurableView | null>(null);
  const listRef = useRef<FlatList<Chapter> | null>(null);
  const baseHeightRef = useRef(0);
  const baseTopRef = useRef(0);
  const scrollOffsetRef = useRef(0);
  const keyboardHeightRef = useRef(0);
  const isCommentFocusedRef = useRef(false);
  const measureFormRef = useRef<FormMeasureFn | null>(null);
  const pendingScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  const scrollToCommentForm = useCallback(() => {
    const measureForm = measureFormRef.current;
    const containerNode = containerRef.current;
    if (
      !isCommentFocusedRef.current ||
      !measureForm ||
      !containerNode ||
      typeof containerNode.measureInWindow !== 'function'
    ) {
      return;
    }

    containerNode.measureInWindow((_cx, cy, _cw, ch) => {
      // Android adjustPan modunda işletim sistemi ekranı zaten yukarı kaydırdıysa müdahale etme
      if (cy < -4 || (baseTopRef.current > 0 && cy < baseTopRef.current - 20)) {
        return;
      }

      const activeKbHeight = keyboardHeightRef.current;
      const currentShrink =
        Platform.OS === 'android' && baseHeightRef.current > 0
          ? Math.max(0, baseHeightRef.current - ch)
          : 0;
      const unshrunkKb =
        Platform.OS === 'android'
          ? Math.max(0, activeKbHeight - currentShrink)
          : 0;
      const visibleHeight = Math.max(0, ch - unshrunkKb);
      const visibleBottom = cy + visibleHeight;

      measureForm(rect => {
        if (!rect || rect.height <= 0) return;

        const formBottom = rect.y + rect.height;
        const desiredBottom = visibleBottom - 20;
        const deltaDown = formBottom - desiredBottom;

        if (deltaDown > 4) {
          listRef.current?.scrollToOffset({
            offset: Math.max(0, scrollOffsetRef.current + deltaDown),
            animated: true,
          });
        } else if (rect.y < cy + 12) {
          const deltaUp = rect.y - (cy + 12);
          listRef.current?.scrollToOffset({
            offset: Math.max(0, scrollOffsetRef.current + deltaUp),
            animated: true,
          });
        }
      });
    });
  }, []);

  const scheduleScroll = useCallback(
    (delayMs: number) => {
      if (pendingScrollTimerRef.current) {
        clearTimeout(pendingScrollTimerRef.current);
      }
      pendingScrollTimerRef.current = setTimeout(() => {
        pendingScrollTimerRef.current = null;
        scrollToCommentForm();
      }, delayMs);
    },
    [scrollToCommentForm],
  );

  useEffect(() => {
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, e => {
      const h = e.endCoordinates?.height ?? 0;
      keyboardHeightRef.current = h;
      setKeyboardHeight(h);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      keyboardHeightRef.current = 0;
      isCommentFocusedRef.current = false;
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
      if (pendingScrollTimerRef.current) {
        clearTimeout(pendingScrollTimerRef.current);
        pendingScrollTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (keyboardHeight > 0 && isCommentFocusedRef.current) {
      scheduleScroll(140);
    }
  }, [keyboardHeight, scheduleScroll]);

  const handleContainerLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const h = e.nativeEvent.layout.height;
      setContainerHeight(h);
      if (keyboardHeight === 0) {
        baseHeightRef.current = h;
        containerRef.current?.measureInWindow?.((_x, y) => {
          baseTopRef.current = y;
        });
      }
    },
    [keyboardHeight],
  );

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollOffsetRef.current = e.nativeEvent.contentOffset.y;
    },
    [],
  );

  const handleCommentInputFocus = useCallback(
    (measureForm: FormMeasureFn) => {
      measureFormRef.current = measureForm;
      isCommentFocusedRef.current = true;
      if (keyboardHeightRef.current > 0) {
        scheduleScroll(100);
      }
    },
    [scheduleScroll],
  );

  const handleCommentInputBlur = useCallback(() => {
    isCommentFocusedRef.current = false;
  }, []);

  const androidShrink =
    Platform.OS === 'android' && baseHeightRef.current > 0
      ? Math.max(0, baseHeightRef.current - containerHeight)
      : 0;
  const extraBottomPadding =
    Platform.OS === 'android' && keyboardHeight > 0
      ? Math.max(0, keyboardHeight - androidShrink) + 48
      : 40;

  const loadSeriesState = useCallback(() => {
    let active = true;
    Promise.all([
      getReadingProgress(series.id),
      getFavoriteIds(),
      getReadChapterIds(series.id),
      getExtraChapters(series.id),
    ]).then(([saved, favs, readIds, extra]) => {
      if (active) {
        setProgress(saved);
        setIsFavorite(favs.includes(series.id));
        setReadChapters(readIds);
        const baseIds = new Set((series.chapters || []).map(c => c.id));
        const uniqueExtra = extra.filter(c => !baseIds.has(c.id));
        setChapters([...(series.chapters || []), ...uniqueExtra]);
      }
    });
    return () => {
      active = false;
    };
  }, [series.id, series.chapters]);

  useEffect(() => {
    if (prevUserKeyRef.current !== userKey) {
      prevUserKeyRef.current = userKey;
      setProgress(null);
      setIsFavorite(false);
      setReadChapters([]);
      return loadSeriesState();
    }
    return undefined;
  }, [userKey, loadSeriesState]);

  useFocusEffect(loadSeriesState);

  const activeSeries = useMemo(() => ({ ...series, chapters }), [series, chapters]);
  const readableChapters = useMemo(
    () => chapters.filter(c => c.pages && c.pages.length > 0),
    [chapters],
  );

  const { cleanedSynopsis, externalLink } = useMemo(() => {
    const raw = series.synopsis || '';
    const cleaned = raw.split(/\r?\n-{3,}\r?\n/)[0].trim();
    return {
      cleanedSynopsis: cleaned,
      externalLink: extractExternalLink(series, raw),
    };
  }, [series]);

  const handleOpenExternalLink = useCallback(async () => {
    if (!externalLink) return;
    try {
      await Linking.openURL(externalLink.url);
    } catch {
      Alert.alert('Bağlantı Açılamadı', 'Harici bağlantı tarayıcıda açılamadı.');
    }
  }, [externalLink]);

  const handleContinue = () => {
    if (readableChapters.length === 0) {
      if (externalLink) {
        Alert.alert(
          'Okunabilir Bölüm Yok',
          isAdmin
            ? 'Bu seri yalnızca katalog veya harici önizleme bilgisi içeriyor. Önizlemeyi tarayıcıda açabilir veya "+ Cihazdan Bölüm Ekle" ile galerinizdeki sayfaları ekleyebilirsiniz.'
            : 'Bu seri yalnızca katalog veya harici önizleme bilgisi içeriyor. Resmi önizlemeyi tarayıcıda açabilirsiniz.',
          [
            { text: 'Kapat', style: 'cancel' },
            { text: 'Önizlemeyi Aç', onPress: handleOpenExternalLink },
          ],
        );
      } else {
        Alert.alert(
          'Bölüm Bulunamadı',
          isAdmin
            ? 'Bu seride henüz okunabilir bölüm yok. "+ Cihazdan Bölüm Ekle" ile galerinizdeki sayfaları ekleyebilirsiniz.'
            : 'Bu seride henüz okunabilir bölüm bulunmuyor.',
        );
      }
      return;
    }

    if (progress) {
      const savedChapter =
        readableChapters.find(c => c.id === progress.chapterId) ?? readableChapters[0];
      navigation.navigate('Reader', {
        series: activeSeries,
        chapter: savedChapter,
        initialPageIndex: progress.pageIndex,
      });
    } else {
      navigation.navigate('Reader', {
        series: activeSeries,
        chapter: readableChapters[0],
        initialPageIndex: 0,
      });
    }
  };

  const handleAddChapterFromGallery = async () => {
    if (!isAdmin) {
      Alert.alert('Yetkisiz İşlem', 'Bölüm eklemek için admin yetkisi gerekir.');
      return;
    }

    const res = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 0 });
    if (!res.assets || res.assets.length === 0) return;

    const pages = res.assets
      .filter(a => Boolean(a.uri))
      .map((asset, idx) => ({
        id: `local-p-${Date.now()}-${idx}`,
        pageNumber: idx + 1,
        imageUrl: asset.uri!,
      }));

    if (pages.length === 0) return;

    const nextNum = chapters.length + 1;
    const newChapter: Chapter = {
      id: `local-ch-${Date.now()}`,
      number: nextNum,
      title: `${nextNum}. Bölüm (Yerel)`,
      pages,
    };

    await addChapterToSeries(series.id, newChapter);
    setChapters(prev => [...prev, newChapter]);
  };

  const handleToggleFav = async () => {
    const updated = await toggleFavorite(series.id);
    setIsFavorite(updated.includes(series.id));
  };

  const handleToggleChapterRead = async (chapterId: string) => {
    const updated = await toggleChapterRead(series.id, chapterId);
    setReadChapters(updated);
  };

  const renderChapter = ({ item }: { item: Chapter }) => {
    const isRead = readChapters.includes(item.id);
    return (
      <View style={[styles.chapterRow, isRead && styles.chapterRowRead]}>
        <TouchableOpacity
          style={styles.chapterMain}
          onPress={() =>
            navigation.navigate('Reader', {
              series: activeSeries,
              chapter: item,
              initialPageIndex: 0,
            })
          }
        >
          <Text style={[styles.chapterTitle, isRead && styles.chapterTitleRead]}>
            {item.title}
          </Text>
          <Text style={styles.chapterMeta}>{item.pages.length} Sayfa</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.readBadge, isRead && styles.readBadgeActive]}
          onPress={() => handleToggleChapterRead(item.id)}
        >
          <Text style={styles.readBadgeText}>
            {isRead ? '✓ Okundu' : 'Okundu İşaretle'}
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  const commentsFooter = useMemo(
    () => (
      <View style={styles.commentsFooter}>
        <CommentsSection
          seriesId={series.id}
          isAdmin={isAdmin}
          placeholder="Bu seri hakkında yorum yaz..."
          onInputFocus={handleCommentInputFocus}
          onInputBlur={handleCommentInputBlur}
        />
      </View>
    ),
    [series.id, isAdmin, handleCommentInputFocus, handleCommentInputBlur],
  );

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <View
        ref={node => {
          containerRef.current = node;
        }}
        collapsable={false}
        style={styles.container}
        onLayout={handleContainerLayout}
      >
        <FlatList
          ref={listRef}
          data={chapters}
          keyExtractor={item => item.id}
          renderItem={renderChapter}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: extraBottomPadding },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          removeClippedSubviews={false}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          ListEmptyComponent={
            <Text style={styles.emptyChapterText}>
              {isAdmin
                ? 'Bu seride henüz okunabilir bölüm yok. "+ Cihazdan Bölüm Ekle" ile cihazınızdan sayfa ekleyebilirsiniz.'
                : externalLink
                ? 'Bu seride henüz uygulama içi bölüm yok. Yukarıdan resmi önizlemeyi açabilirsiniz.'
                : 'Bu seride henüz okunabilir bölüm bulunmuyor.'}
            </Text>
          }
          ListHeaderComponent={
            <View style={styles.header}>
              <View style={styles.topRow}>
                <Image source={{ uri: series.coverUrl }} style={styles.cover} />
                <View style={styles.meta}>
                  <Text style={styles.title}>{series.title}</Text>
                  <Text style={styles.author}>{series.author}</Text>
                  <Text style={styles.directionTag}>
                    {series.type} •{' '}
                    {series.direction === 'rtl' ? 'Sağdan Sola' : 'Soldan Sağa'}
                  </Text>
                  <TouchableOpacity
                    style={styles.favBtn}
                    onPress={handleToggleFav}
                  >
                    <Text style={styles.favBtnText}>
                      {isFavorite ? '♥ Favorilerde' : '♡ Favorilere Ekle'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
              {Boolean(cleanedSynopsis) && (
                <View>
                  <Text
                    style={styles.synopsis}
                    numberOfLines={synopsisExpanded ? undefined : 5}
                  >
                    {cleanedSynopsis}
                  </Text>
                  {cleanedSynopsis.length > 220 && (
                    <TouchableOpacity
                      style={styles.expandBtn}
                      onPress={() => setSynopsisExpanded(prev => !prev)}
                    >
                      <Text style={styles.expandBtnText}>
                        {synopsisExpanded ? 'Daralt ▲' : 'Devamını Oku ▼'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
              <TouchableOpacity
                style={[
                  styles.primaryButton,
                  readableChapters.length === 0 && styles.primaryButtonDisabled,
                ]}
                onPress={handleContinue}
              >
                <Text style={styles.primaryButtonText}>
                  {readableChapters.length === 0
                    ? 'Okunabilir Bölüm Yok'
                    : progress
                    ? `Kaldığın Yerden Devam Et (Sayfa ${progress.pageIndex + 1})`
                    : 'Okumaya Başla'}
                </Text>
              </TouchableOpacity>
              {externalLink && (
                <TouchableOpacity
                  style={styles.externalButton}
                  onPress={handleOpenExternalLink}
                >
                  <Text style={styles.externalButtonText}>
                    {getExternalButtonLabel(externalLink.label, externalLink.url)}
                  </Text>
                </TouchableOpacity>
              )}
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionHeading}>
                  Bölümler ({chapters.length})
                </Text>
                {isAdmin && (
                  <TouchableOpacity
                    style={styles.addChapterBtn}
                    onPress={handleAddChapterFromGallery}
                  >
                    <Text style={styles.addChapterBtnText}>
                      + Cihazdan Bölüm Ekle
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          }
          ListFooterComponent={commentsFooter}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0E0E12' },
  content: { paddingHorizontal: 16, paddingTop: 16 },
  header: { marginBottom: 12 },
  topRow: { flexDirection: 'row', gap: 14 },
  cover: { width: 110, height: 155, borderRadius: 10, backgroundColor: '#252530' },
  meta: { flex: 1, justifyContent: 'center' },
  title: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  author: { color: '#9CA3AF', fontSize: 14, marginTop: 4 },
  directionTag: { color: '#7CC4FA', fontSize: 12, fontWeight: '600', marginTop: 8 },
  favBtn: {
    marginTop: 10,
    alignSelf: 'flex-start',
    backgroundColor: '#18181F',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#374151',
  },
  favBtnText: { color: '#F87171', fontSize: 12, fontWeight: '700' },
  synopsis: { color: '#D1D5DB', fontSize: 14, lineHeight: 20, marginTop: 14 },
  expandBtn: { marginTop: 6, alignSelf: 'flex-start' },
  expandBtnText: { color: '#7CC4FA', fontSize: 12, fontWeight: '700' },
  primaryButton: {
    marginTop: 16,
    backgroundColor: '#2563EB',
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
  },
  primaryButtonDisabled: { backgroundColor: '#374151' },
  primaryButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  externalButton: {
    marginTop: 10,
    backgroundColor: '#1E293B',
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#38BDF8',
    alignItems: 'center',
  },
  externalButtonText: { color: '#7CC4FA', fontSize: 14, fontWeight: '700' },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 22,
    marginBottom: 8,
  },
  sectionHeading: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  addChapterBtn: {
    backgroundColor: '#1F2937',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#3B82F6',
  },
  addChapterBtnText: { color: '#7CC4FA', fontSize: 12, fontWeight: '700' },
  emptyChapterText: { color: '#9CA3AF', fontSize: 13, textAlign: 'center', marginTop: 16 },
  chapterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#18181F',
    padding: 14,
    borderRadius: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#262630',
  },
  chapterRowRead: { opacity: 0.65 },
  chapterMain: { flex: 1 },
  chapterTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  chapterTitleRead: { color: '#9CA3AF' },
  chapterMeta: { color: '#9CA3AF', fontSize: 12, marginTop: 2 },
  readBadge: {
    backgroundColor: '#262630',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  readBadgeActive: { backgroundColor: '#065F46' },
  readBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  commentsFooter: {
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#262630',
    paddingTop: 4,
  },
});
