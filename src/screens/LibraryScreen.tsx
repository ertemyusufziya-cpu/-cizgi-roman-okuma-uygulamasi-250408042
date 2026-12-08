import React from 'react';
import { FlatList, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { SAMPLE_SERIES } from '../services/mangaSource';
import { MangaSeries } from '../types/manga';

type Props = NativeStackScreenProps<RootStackParamList, 'Library'>;

export default function LibraryScreen({ navigation }: Props) {
  const renderItem = ({ item }: { item: MangaSeries }) => (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      onPress={() => navigation.navigate('Detail', { series: item })}
    >
      <Image source={{ uri: item.coverUrl }} style={styles.cover} />
      <View style={styles.badge}>
        <Text style={styles.badgeText}>{item.type}</Text>
      </View>
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={1}>
          {item.title}
        </Text>
        <Text style={styles.subtitle}>{item.chapters.length} Bölüm</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={SAMPLE_SERIES}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        numColumns={2}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.listContent}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0E0E12' },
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
  info: { padding: 10 },
  title: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  subtitle: { color: '#9CA3AF', fontSize: 12, marginTop: 4 },
});