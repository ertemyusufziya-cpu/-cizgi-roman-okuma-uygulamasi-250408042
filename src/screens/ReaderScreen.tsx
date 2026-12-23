import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  FlatListProps,
  Image,
  ImageURISource,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import PageSlider from '../components/PageSlider';
import ZoomablePage from '../components/ZoomablePage';
import { RootStackParamList } from '../navigation/AppNavigator';
import { markChapterAsRead, saveReadingProgress } from '../services/mangaStorage';
import { MangaPage, ReadingMode } from '../types/manga';

type Props = NativeStackScreenProps<RootStackParamList, 'Reader'>;

function buildWebtoonSource(url: string): ImageURISource {
  if (!url || !url.startsWith('http')) {
    return { uri: url };
  }
  if (url.includes('mangadex')) {
    return {
      uri: url,
      headers: {
        Referer: 'https://mangadex.org/',
        'User-Agent': 'MangaComicReader/1.0',
      },
    };
  }
  return {
    uri: url,
    headers: {
      Referer: 'https://chapmanganato.to/',
    },
  };
}

export default function ReaderScreen({ route, navigation }: Props) {
  const { series, chapter, initialPageIndex = 0 } = route.params;
  const { width, height } = useWindowDimensions();

  const hasPages = chapter.pages.length > 0;
  const safeInitialIndex = hasPages
    ? Math.min(Math.max(initialPageIndex, 0), chapter.pages.length - 1)
    : 0;

  const [currentIndex, setCurrentIndex] = useState(safeInitialIndex);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [readingMode, setReadingMode] = useState<ReadingMode>('horizontal');
  const [isZoomed, setIsZoomed] = useState(false);
  const flatListRef = useRef<FlatList<MangaPage>>(null);

  const isRtl = series.direction === 'rtl' && readingMode === 'horizontal';
  const currentChapterIdx = series.chapters.findIndex(c => c.id === chapter.id);
  const nextChapter =
    currentChapterIdx >= 0 && currentChapterIdx < series.chapters.length - 1
      ? series.chapters[currentChapterIdx + 1]
      : null;

  const isLastPage = hasPages && currentIndex >= chapter.pages.length - 1;

  useEffect(() => {
    if (!hasPages) return;
    saveReadingProgress({
      seriesId: series.id,
      chapterId: chapter.id,
      pageIndex: currentIndex,
      updatedAt: new Date().toISOString(),
    });

    if (isLastPage) {
      markChapterAsRead(series.id, chapter.id);
    }
  }, [series.id, chapter.id, currentIndex, isLastPage, hasPages]);

  const viewabilityConfig = useMemo(() => ({ itemVisiblePercentThreshold: 50 }), []);

  const onViewableItemsChanged = useCallback<
    NonNullable<FlatListProps<MangaPage>['onViewableItemsChanged']>
  >(({ viewableItems }) => {
    if (viewableItems.length > 0 && typeof viewableItems[0].index === 'number') {
      setCurrentIndex(viewableItems[0].index);
      setIsZoomed(false);
    }
  }, []);

  const toggleControls = useCallback(() => {
    setControlsVisible(prev => !prev);
  }, []);

  const handleJumpToPage = useCallback((index: number) => {
    setIsZoomed(false);
    setCurrentIndex(index);
    flatListRef.current?.scrollToIndex({ index, animated: false });
  }, []);

  const handleGoNextChapter = useCallback(() => {
    if (!nextChapter) return;
    setIsZoomed(false);
    navigation.replace('Reader', {
      series,
      chapter: nextChapter,
      initialPageIndex: 0,
    });
  }, [navigation, series, nextChapter]);

  const renderFooter = useCallback(() => {
    if (!nextChapter) return null;
    return (
      <TouchableOpacity style={styles.webtoonNextBtn} onPress={handleGoNextChapter}>
        <Text style={styles.nextChapterText}>Sonraki Bölüm: {nextChapter.title} ›</Text>
      </TouchableOpacity>
    );
  }, [nextChapter, handleGoNextChapter]);

  const webtoonImageStyle = useMemo(
    () => ({ width, height: width * 1.45 }),
    [width],
  );

  const renderPage = useCallback(
    ({ item }: { item: MangaPage }) => {
      if (readingMode === 'webtoon') {
        return (
          <Pressable onPress={toggleControls}>
            <Image
              source={buildWebtoonSource(item.imageUrl)}
              style={webtoonImageStyle}
              resizeMode="cover"
            />
          </Pressable>
        );
      }

      return (
        <ZoomablePage
          imageUrl={item.imageUrl}
          width={width}
          height={height}
          onZoomChange={setIsZoomed}
          onSingleTap={toggleControls}
        />
      );
    },
    [readingMode, toggleControls, webtoonImageStyle, width, height],
  );

  const keyExtractor = useCallback((item: MangaPage) => item.id, []);

  const getItemLayout = useCallback(
    (_: ArrayLike<MangaPage> | null | undefined, index: number) => ({
      length: width,
      offset: width * index,
      index,
    }),
    [width],
  );

  if (!hasPages) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyTitle}>Bu bölümde sayfa görseli bulunamadı</Text>
        <Text style={styles.emptySub}>
          Seri detay ekranından cihazınızdaki görsellerle yeni bölüm ekleyebilirsiniz.
        </Text>
        <TouchableOpacity style={styles.backEmptyBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.nextChapterText}>‹ Seri Detayına Dön</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        key={readingMode}
        ref={flatListRef}
        data={chapter.pages}
        keyExtractor={keyExtractor}
        renderItem={renderPage}
        horizontal={readingMode === 'horizontal'}
        pagingEnabled={readingMode === 'horizontal'}
        scrollEnabled={readingMode === 'webtoon' || !isZoomed}
        inverted={isRtl}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        initialScrollIndex={readingMode === 'horizontal' ? safeInitialIndex : undefined}
        getItemLayout={readingMode === 'horizontal' ? getItemLayout : undefined}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        ListFooterComponent={readingMode === 'webtoon' && nextChapter ? renderFooter : undefined}
      />

      {isLastPage && nextChapter && readingMode === 'horizontal' && (
        <View style={styles.nextChapterBanner}>
          <Text style={styles.bannerLabel}>Bölüm tamamlandı</Text>
          <TouchableOpacity style={styles.nextChapterButton} onPress={handleGoNextChapter}>
            <Text style={styles.nextChapterText}>Sonraki Bölüm: {nextChapter.title} ›</Text>
          </TouchableOpacity>
        </View>
      )}

      {controlsVisible && (
        <SafeAreaView style={styles.topBar} edges={['top']}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Text style={styles.backText}>‹ Geri</Text>
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {chapter.title}
            </Text>
            <Text style={styles.headerSub}>
              {readingMode === 'webtoon'
                ? 'Webtoon (Dikey)'
                : isRtl
                ? 'Sağdan Sola (RTL)'
                : 'Soldan Sağa (LTR)'}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.modeToggle}
            onPress={() => {
              setIsZoomed(false);
              setReadingMode(prev => (prev === 'horizontal' ? 'webtoon' : 'horizontal'));
            }}
          >
            <Text style={styles.modeToggleText}>
              {readingMode === 'horizontal' ? 'Webtoon' : 'Sayfa'}
            </Text>
          </TouchableOpacity>
        </SafeAreaView>
      )}

      {controlsVisible && (
        <SafeAreaView style={styles.bottomBar} edges={['bottom']}>
          <PageSlider
            currentIndex={currentIndex}
            totalPages={chapter.pages.length}
            inverted={isRtl}
            onSelectPage={handleJumpToPage}
          />
          <Text style={styles.pageCounter}>
            Sayfa {currentIndex + 1} / {chapter.pages.length}
          </Text>
        </SafeAreaView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000000' },
  emptyContainer: {
    flex: 1,
    backgroundColor: '#0E0E12',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  emptyTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '700', textAlign: 'center' },
  emptySub: { color: '#9CA3AF', fontSize: 13, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  backEmptyBtn: {
    marginTop: 20,
    backgroundColor: '#2563EB',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(14, 14, 18, 0.92)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  backButton: { paddingVertical: 6, paddingHorizontal: 6 },
  backText: { color: '#7CC4FA', fontSize: 16, fontWeight: '700' },
  headerCenter: { flex: 1, alignItems: 'center', paddingHorizontal: 8 },
  headerTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  headerSub: { color: '#9CA3AF', fontSize: 11, marginTop: 2 },
  modeToggle: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  modeToggleText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(14, 14, 18, 0.92)',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  pageCounter: { color: '#FFFFFF', fontSize: 13, fontWeight: '600', marginTop: 4 },
  nextChapterBanner: {
    position: 'absolute',
    bottom: 95,
    left: 16,
    right: 16,
    backgroundColor: '#18181F',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#3B82F6',
    alignItems: 'center',
  },
  bannerLabel: { color: '#9CA3AF', fontSize: 12, marginBottom: 8 },
  nextChapterButton: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  webtoonNextBtn: {
    margin: 20,
    backgroundColor: '#2563EB',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
  },
  nextChapterText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});