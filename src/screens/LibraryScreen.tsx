import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { getFavoriteIds, loadAllSeries, toggleFavorite } from '../services/mangaStorage';
import { MangaSeries } from '../types/manga';

type Props = NativeStackScreenProps<RootStackParamList, 'Library'>;
type FilterTab = 'Tümü' | 'Manga' | 'Çizgi Roman' | 'Favoriler';

export default function LibraryScreen({ navigation }: Props) {
  const [seriesList, setSeriesList] = useState<MangaSeries[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<FilterTab>('Tümü');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([loadAllSeries('http://10.40.9.49:3000'), getFavoriteIds()]).then(([all, favs]) => {
        if (active) {
          setSeriesList(all);
          setFavoriteIds(favs);
        }
      });
      return () => {
        active = false;
      };
    }, []),
  );

  const handleToggleFav = async (id: string) => {
    const updated = await toggleFavorite(id);
    setFavoriteIds(updated);
  };

  const filteredSeries = useMemo(() => {
    return seriesList.filter(item => {
      const matchesSearch =
        item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.author.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesSearch) return false;
      if (activeTab === 'Manga') return item.type === 'Manga';
      if (activeTab === 'Çizgi Roman') return item.type === 'Çizgi Roman';
      if (activeTab === 'Favoriler') return favoriteIds.includes(item.id);
      return true;
    });
  }, [seriesList, searchQuery, activeTab, favoriteIds]);

  const renderItem = ({ item }: { item: MangaSeries }) => {
    const isFav = favoriteIds.includes(item.id);
    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.85}
        onPress={() => navigation.navigate('Detail', { series: item })}
      >
        <Image source={{ uri: item.coverUrl }} style={styles.cover} />
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{item.type}</Text>
        </View>
        <TouchableOpacity style={styles.favButton} onPress={() => handleToggleFav(item.id)}>
          <Text style={styles.favIcon}>{isFav ? '♥' : '♡'}</Text>
        </TouchableOpacity>
        <View style={styles.info}>
          <Text style={styles.title} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={styles.subtitle}>{item.chapters.length} Bölüm</Text>
        </View>
      </TouchableOpacity>
    );
  };

  const tabs: FilterTab[] = ['Tümü', 'Manga', 'Çizgi Roman', 'Favoriler'];

  return (
    <View style={styles.container}>
      <View style={styles.topControls}>
        <View style={styles.searchRow}>
          <TextInput
            style={styles.searchInput}
            placeholder="Seri veya yazar ara..."
            placeholderTextColor="#6B7280"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => navigation.navigate('AddSeries')}
          >
            <Text style={styles.addButtonText}>+ Seri Ekle</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.tabRow}>
          {tabs.map(tab => (
            <TouchableOpacity
              key={tab}
              style={[styles.tab, activeTab === tab && styles.tabActive]}
              onPress={() => setActiveTab(tab)}
            >
              <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>{tab}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <FlatList
        data={filteredSeries}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        numColumns={2}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <Text style={styles.emptyText}>Aramanıza veya seçili filtreye uygun seri bulunamadı.</Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0E0E12' },
  topControls: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 4 },
  searchRow: { flexDirection: 'row', gap: 8 },
  searchInput: {
    flex: 1,
    backgroundColor: '#18181F',
    color: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#262630',
  },
  addButton: {
    backgroundColor: '#2563EB',
    borderRadius: 10,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  addButtonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  tabRow: { flexDirection: 'row', gap: 6, marginTop: 10 },
  tab: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#18181F',
    borderWidth: 1,
    borderColor: '#262630',
  },
  tabActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  tabText: { color: '#9CA3AF', fontSize: 12, fontWeight: '600' },
  tabTextActive: { color: '#FFFFFF' },
  listContent: { padding: 12 },
  row: { justifyContent: 'space-between', marginBottom: 14 },
  card: {
    width: '48%',
    backgroundColor: '#18181F',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#262630',
  },
  cover: { width: '100%', height: 210, backgroundColor: '#252530' },
  badge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: 'rgba(14, 14, 18, 0.85)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  badgeText: { color: '#7CC4FA', fontSize: 11, fontWeight: '700' },
  favButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(14, 14, 18, 0.85)',
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  favIcon: { color: '#F87171', fontSize: 16, fontWeight: '700' },
  info: { padding: 10 },
  title: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  subtitle: { color: '#9CA3AF', fontSize: 12, marginTop: 4 },
  emptyText: { color: '#9CA3AF', textAlign: 'center', marginTop: 40, fontSize: 14 },
});