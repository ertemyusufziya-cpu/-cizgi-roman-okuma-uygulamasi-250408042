import React, { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  FlatListProps,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { saveReadingProgress } from '../services/mangaStorage';
import { MangaPage } from '../types/manga';

type Props = NativeStackScreenProps<RootStackParamList, 'Reader'>;

export default function ReaderScreen({ route, navigation }: Props) {
  const { series, chapter, initialPageIndex = 0 } = route.params;
  const { width, height } = useWindowDimensions();
  const [currentIndex, setCurrentIndex] = useState(initialPageIndex);
  const [controlsVisible, setControlsVisible] = useState(true);

  const isRtl = series.direction === 'rtl';

  useEffect(() => {
    saveReadingProgress({
      seriesId: series.id,
      chapterId: chapter.id,
      pageIndex: currentIndex,
      updatedAt: new Date().toISOString(),
    });
  }, [series.id, chapter.id, currentIndex]);

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 50 }).current;
  const onViewableItemsChanged = useRef<
    NonNullable<FlatListProps<MangaPage>['onViewableItemsChanged']>
  >(({ viewableItems }) => {
    if (viewableItems.length > 0 && typeof viewableItems[0].index === 'number') {
      setCurrentIndex(viewableItems[0].index);
    }
  }).current;

  const renderPage = ({ item }: { item: MangaPage }) => (
    <Pressable
      style={[styles.pageContainer, { width, height }]}
      onPress={() => setControlsVisible(prev => !prev)}
    >
      <Image source={{ uri: item.imageUrl }} style={{ width, height }} resizeMode="contain" />
    </Pressable>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={chapter.pages}
        keyExtractor={item => item.id}
        renderItem={renderPage}
        horizontal
        pagingEnabled
        inverted={isRtl}
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={initialPageIndex}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
      />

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
              {isRtl ? 'Sağdan Sola (RTL)' : 'Soldan Sağa (LTR)'}
            </Text>
          </View>
          <View style={styles.placeholder} />
        </SafeAreaView>
      )}

      {controlsVisible && (
        <SafeAreaView style={styles.bottomBar} edges={['bottom']}>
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
  pageContainer: { justifyContent: 'center', alignItems: 'center', backgroundColor: '#000000' },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(14, 14, 18, 0.9)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  backButton: { paddingVertical: 6, paddingHorizontal: 8 },
  backText: { color: '#7CC4FA', fontSize: 16, fontWeight: '700' },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  headerSub: { color: '#9CA3AF', fontSize: 11, marginTop: 2 },
  placeholder: { width: 52 },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(14, 14, 18, 0.9)',
    alignItems: 'center',
    paddingVertical: 12,
  },
  pageCounter: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
});