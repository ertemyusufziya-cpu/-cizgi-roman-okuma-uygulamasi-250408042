import React, { useCallback, useState } from 'react';
import { FlatList, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { getReadingProgress } from '../services/mangaStorage';
import { Chapter, ReadingProgress } from '../types/manga';

type Props = NativeStackScreenProps<RootStackParamList, 'Detail'>;

export default function DetailScreen({ route, navigation }: Props) {
  const { series } = route.params;
  const [progress, setProgress] = useState<ReadingProgress | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getReadingProgress(series.id).then(saved => {
        if (active) {
          setProgress(saved);
        }
      });
      return () => {
        active = false;
      };
    }, [series.id]),
  );

  const handleContinue = () => {
    if (progress) {
      const savedChapter =
        series.chapters.find(c => c.id === progress.chapterId) ?? series.chapters[0];
      navigation.navigate('Reader', {
        series,
        chapter: savedChapter,
        initialPageIndex: progress.pageIndex,
      });
    } else if (series.chapters.length > 0) {
      navigation.navigate('Reader', {
        series,
        chapter: series.chapters[0],
        initialPageIndex: 0,
      });
    }
  };

  const renderChapter = ({ item }: { item: Chapter }) => (
    <TouchableOpacity
      style={styles.chapterRow}
      onPress={() =>
        navigation.navigate('Reader', { series, chapter: item, initialPageIndex: 0 })
      }
    >
      <View>
        <Text style={styles.chapterTitle}>{item.title}</Text>
        <Text style={styles.chapterMeta}>{item.pages.length} Sayfa</Text>
      </View>
      <Text style={styles.readLink}>Oku ›</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={series.chapters}
        keyExtractor={item => item.id}
        renderItem={renderChapter}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.topRow}>
              <Image source={{ uri: series.coverUrl }} style={styles.cover} />
              <View style={styles.meta}>
                <Text style={styles.title}>{series.title}</Text>
                <Text style={styles.author}>{series.author}</Text>
                <Text style={styles.directionTag}>
                  Okuma Yönü:{' '}
                  {series.direction === 'rtl'
                    ? 'Sağdan Sola (Manga)'
                    : 'Soldan Sağa (Çizgi Roman)'}
                </Text>
              </View>
            </View>
            <Text style={styles.synopsis}>{series.synopsis}</Text>
            <TouchableOpacity style={styles.primaryButton} onPress={handleContinue}>
              <Text style={styles.primaryButtonText}>
                {progress
                  ? `Kaldığın Yerden Devam Et (Sayfa ${progress.pageIndex + 1})`
                  : 'Okumaya Başla'}
              </Text>
            </TouchableOpacity>
            <Text style={styles.sectionHeading}>Bölümler</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0E0E12' },
  content: { padding: 16 },
  header: { marginBottom: 12 },
  topRow: { flexDirection: 'row', gap: 14 },
  cover: { width: 110, height: 155, borderRadius: 10, backgroundColor: '#252530' },
  meta: { flex: 1, justifyContent: 'center' },
  title: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
  author: { color: '#9CA3AF', fontSize: 14, marginTop: 4 },
  directionTag: { color: '#7CC4FA', fontSize: 12, fontWeight: '600', marginTop: 10 },
  synopsis: { color: '#D1D5DB', fontSize: 14, lineHeight: 20, marginTop: 14 },
  primaryButton: {
    marginTop: 16,
    backgroundColor: '#2563EB',
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  sectionHeading: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', marginTop: 22, marginBottom: 8 },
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
  chapterTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  chapterMeta: { color: '#9CA3AF', fontSize: 12, marginTop: 2 },
  readLink: { color: '#7CC4FA', fontSize: 14, fontWeight: '700' },
});