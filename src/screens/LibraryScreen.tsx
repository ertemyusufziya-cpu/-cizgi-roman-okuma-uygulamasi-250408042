import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/AppNavigator';
import {
  getAllReadingProgress,
  getFavoriteIds,
  loadAllSeries,
  toggleFavorite,
} from '../services/mangaStorage';
import { MangaSeries, ReadingProgress } from '../types/manga';

type Props = NativeStackScreenProps<RootStackParamList, 'Library'>;
type FilterTab = 'Tümü' | 'Manga' | 'Çizgi Roman' | 'Favoriler';

const FILTERS: FilterTab[] = ['Tümü', 'Manga', 'Çizgi Roman', 'Favoriler'];

export default function LibraryScreen({ navigation }: Props) {
  const { user, isAdmin } = useAuth();
  const userKey = user?.uid ?? 'guest';
  const { width } = useWindowDimensions();

  const [seriesList, setSeriesList] = useState<MangaSeries[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, ReadingProgress>>({});
  const [activeFilter, setActiveFilter] = useState<FilterTab>('Tümü');
  const [queryText, setQueryText] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const hasLoadedRef = useRef(false);
  const seriesRequestIdRef = useRef(0);
  const userRequestIdRef = useRef(0);
  const prevUserKeyRef = useRef(userKey);

  const cardWidth = useMemo(() => {
    const horizontalPadding = 32;
    const gap = 12;
    return Math.floor((width - horizontalPadding - gap) / 2);
  }, [width]);

  const syncUserState = useCallback(async () => {
    const userReqId = ++userRequestIdRef.current;
    const [favs, progress] = await Promise.all([
      getFavoriteIds(),
      getAllReadingProgress(),
    ]);
    if (userReqId !== userRequestIdRef.current) return;
    setFavoriteIds(favs);
    setProgressMap(progress);
  }, []);

  const loadLibrary = useCallback(async (forceRefresh = false) => {
    const seriesReqId = ++seriesRequestIdRef.current;
    const userReqId = ++userRequestIdRef.current;

    if (forceRefresh) {
      setRefreshing(true);
    } else if (!hasLoadedRef.current) {
      setLoading(true);
    }

    try {
      const [allSeries, favs, progress] = await Promise.all([
        loadAllSeries(forceRefresh),
        getFavoriteIds(),
        getAllReadingProgress(),
      ]);

      if (seriesReqId === seriesRequestIdRef.current) {
        hasLoadedRef.current = true;
        setSeriesList(prev => (prev === allSeries ? prev : allSeries));
      }
      if (userReqId === userRequestIdRef.current) {
        setFavoriteIds(favs);
        setProgressMap(progress);
      }
    } finally {
      if (seriesReqId === seriesRequestIdRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    if (prevUserKeyRef.current !== userKey) {
      prevUserKeyRef.current = userKey;
      setFavoriteIds([]);
      setProgressMap({});
      syncUserState();
    }
  }, [userKey, syncUserState]);

  useFocusEffect(
    useCallback(() => {
      loadLibrary(false);
    }, [loadLibrary]),
  );

  const handleToggleFavorite = useCallback(async (seriesId: string) => {
    const updated = await toggleFavorite(seriesId);
    setFavoriteIds(updated);
  }, []);

  const filteredSeries = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return seriesList.filter(item => {
      if (activeFilter === 'Manga' && item.type !== 'Manga') return false;
      if (activeFilter === 'Çizgi Roman' && item.type !== 'Çizgi Roman') {
        return false;
      }
      if (activeFilter === 'Favoriler' && !favoriteIds.includes(item.id)) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.author.toLowerCase().includes(q)
      );
    });
  }, [seriesList, activeFilter, favoriteIds, queryText]);

  const renderCard = useCallback(
    ({ item }: { item: MangaSeries }) => {
      const isFav = favoriteIds.includes(item.id);
      const chapterCount = Array.isArray(item.chapters)
        ? item.chapters.length
        : 0;
      const hasProgress = Boolean(progressMap[item.id]);

      return (
        <TouchableOpacity
          activeOpacity={0.86}
          style={[styles.card, { width: cardWidth }]}
          onPress={() => navigation.navigate('Detail', { series: item })}
        >
          <View
            style={[styles.coverWrap, { height: Math.round(cardWidth * 1.42) }]}
          >
            <Image
              source={{ uri: item.coverUrl }}
              style={styles.cover}
              fadeDuration={0}
            />

            <View style={styles.topRow}>
              <View style={styles.typeBadge}>
                <Text style={styles.typeBadgeText}>{item.type}</Text>
              </View>
              <TouchableOpacity
                activeOpacity={0.8}
                style={[styles.favBtn, isFav && styles.favBtnActive]}
                onPress={() => handleToggleFavorite(item.id)}
              >
                <Text style={[styles.favIcon, isFav && styles.favIconActive]}>
                  {isFav ? '♥' : '♡'}
                </Text>
              </TouchableOpacity>
            </View>

            {hasProgress && (
              <View style={styles.readingDotWrap}>
                <Text style={styles.readingDotText}>Okunuyor</Text>
              </View>
            )}
          </View>

          <View style={styles.cardBody}>
            <Text style={styles.cardTitle} numberOfLines={2}>
              {item.title}
            </Text>
            <Text style={styles.cardMeta} numberOfLines={1}>
              {chapterCount > 0 ? `${chapterCount} bölüm` : 'Katalog'} •{' '}
              {item.author}
            </Text>
          </View>
        </TouchableOpacity>
      );
    },
    [cardWidth, favoriteIds, progressMap, handleToggleFavorite, navigation],
  );

  const emptyElement = useMemo(() => {
    if (loading) return undefined;
    return (
      <View style={styles.emptyBox}>
        <Text style={styles.emptyTitle}>
          {queryText.trim()
            ? 'Eşleşen seri bulunamadı'
            : activeFilter === 'Favoriler'
            ? 'Henüz favori serin yok'
            : 'Kütüphane henüz boş'}
        </Text>
        <Text style={styles.emptySub}>
          {isAdmin && !queryText.trim() && activeFilter === 'Tümü'
            ? 'Yönetici panelinden yeni seriler ekleyerek başlayabilirsin.'
            : 'Farklı bir filtre seçebilir veya aşağı çekerek yenileyebilirsin.'}
        </Text>
        {isAdmin && !queryText.trim() && activeFilter === 'Tümü' && (
          <TouchableOpacity
            style={styles.emptyBtn}
            onPress={() => navigation.navigate('AddSeries')}
          >
            <Text style={styles.emptyBtnText}>+ İlk Seriyi Ekle</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }, [loading, queryText, activeFilter, isAdmin, navigation]);

  return (
    <View style={styles.container}>
      <View style={styles.controlsWrap}>
        <View style={styles.searchWrap}>
          <TextInput
            style={styles.searchInput}
            value={queryText}
            onChangeText={setQueryText}
            placeholder="Seri veya yazar ara..."
            placeholderTextColor="#64748B"
            returnKeyType="search"
          />
          {queryText.length > 0 && (
            <TouchableOpacity
              style={styles.clearBtn}
              onPress={() => setQueryText('')}
            >
              <Text style={styles.clearBtnText}>×</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.filterRow}>
          {FILTERS.map(tab => {
            const active = activeFilter === tab;
            return (
              <TouchableOpacity
                key={tab}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setActiveFilter(tab)}
              >
                <Text
                  style={[styles.filterText, active && styles.filterTextActive]}
                >
                  {tab}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {!loading && (
          <Text style={styles.resultCount}>
            {filteredSeries.length} seri listeleniyor
          </Text>
        )}
      </View>

      {loading && !refreshing && seriesList.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#3B82F6" />
        </View>
      ) : (
        <FlatList
          data={filteredSeries}
          keyExtractor={item => item.id}
          numColumns={2}
          columnWrapperStyle={styles.columnWrap}
          contentContainerStyle={styles.listContent}
          renderItem={renderCard}
          ListEmptyComponent={emptyElement}
          initialNumToRender={6}
          maxToRenderPerBatch={6}
          windowSize={5}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadLibrary(true)}
              tintColor="#3B82F6"
              colors={['#3B82F6']}
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0D12' },
  controlsWrap: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#161B26',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#131720',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1E2534',
  },
  searchInput: {
    flex: 1,
    color: '#F8FAFC',
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
  },
  clearBtn: { paddingHorizontal: 14, paddingVertical: 8 },
  clearBtnText: { color: '#94A3B8', fontSize: 18, fontWeight: '700' },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    flexWrap: 'wrap',
  },
  filterPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#131720',
    borderWidth: 1,
    borderColor: '#1E2534',
  },
  filterPillActive: {
    backgroundColor: '#3B82F6',
    borderColor: '#3B82F6',
  },
  filterText: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  filterTextActive: { color: '#FFFFFF', fontWeight: '700' },
  resultCount: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 10,
    letterSpacing: 0.2,
  },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 16, paddingBottom: 32, flexGrow: 1 },
  columnWrap: { justifyContent: 'space-between', marginBottom: 14 },
  card: {
    backgroundColor: '#131720',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1E2534',
    overflow: 'hidden',
  },
  coverWrap: {
    width: '100%',
    backgroundColor: '#1B2130',
    position: 'relative',
  },
  cover: { width: '100%', height: '100%' },
  topRow: {
    position: 'absolute',
    top: 8,
    left: 8,
    right: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  typeBadge: {
    backgroundColor: 'rgba(11, 13, 18, 0.82)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  typeBadgeText: { color: '#F8FAFC', fontSize: 10, fontWeight: '700' },
  favBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(11, 13, 18, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  favBtnActive: {
    backgroundColor: 'rgba(127, 29, 29, 0.88)',
    borderColor: '#F87171',
  },
  favIcon: { color: '#E2E8F0', fontSize: 14 },
  favIconActive: { color: '#FCA5A5' },
  readingDotWrap: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(59, 130, 246, 0.9)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  readingDotText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  cardBody: { padding: 10 },
  cardTitle: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
  cardMeta: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 4,
  },
  emptyBox: {
    marginTop: 56,
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  emptyTitle: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptySub: {
    color: '#94A3B8',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },
  emptyBtn: {
    marginTop: 16,
    backgroundColor: '#3B82F6',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
  },
  emptyBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
});
