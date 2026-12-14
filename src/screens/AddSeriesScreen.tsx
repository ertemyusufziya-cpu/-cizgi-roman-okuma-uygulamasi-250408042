import React, { useState } from 'react';
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { addCustomSeries } from '../services/mangaStorage';
import { MangaPage, SeriesType } from '../types/manga';

type Props = NativeStackScreenProps<RootStackParamList, 'AddSeries'>;

export default function AddSeriesScreen({ navigation }: Props) {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [type, setType] = useState<SeriesType>('Manga');
  const [synopsis, setSynopsis] = useState('');
  const [coverUri, setCoverUri] = useState<string>('');
  const [pages, setPages] = useState<MangaPage[]>([]);

  const pickCover = async () => {
    const res = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 1 });
    if (res.assets && res.assets[0]?.uri) {
      setCoverUri(res.assets[0].uri);
    }
  };

  const pickPages = async () => {
    const res = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 0 });
    if (res.assets && res.assets.length > 0) {
      const mapped: MangaPage[] = res.assets
        .filter(a => Boolean(a.uri))
        .map((asset, idx) => ({
          id: `custom-p-${Date.now()}-${idx}`,
          pageNumber: idx + 1,
          imageUrl: asset.uri!,
        }));
      setPages(mapped);
    }
  };

  const handleSave = async () => {
    if (!title.trim() || pages.length === 0) {
      Alert.alert('Eksik Bilgi', 'Lütfen seri adını girin ve en az 1 sayfa görseli seçin.');
      return;
    }

    await addCustomSeries({
      id: `custom-${Date.now()}`,
      title: title.trim(),
      author: author.trim() || 'Yerel Eser',
      type,
      direction: type === 'Manga' ? 'rtl' : 'ltr',
      coverUrl: coverUri || pages[0].imageUrl,
      synopsis: synopsis.trim() || 'Cihaz depolamasından eklenen özel seri.',
      isCustom: true,
      chapters: [
        {
          id: `custom-ch-${Date.now()}`,
          number: 1,
          title: '1. Bölüm',
          pages,
        },
      ],
    });

    navigation.goBack();
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.label}>Seri Türü</Text>
      <View style={styles.typeRow}>
        {(['Manga', 'Çizgi Roman'] as SeriesType[]).map(item => (
          <TouchableOpacity
            key={item}
            style={[styles.typeBtn, type === item && styles.typeBtnActive]}
            onPress={() => setType(item)}
          >
            <Text style={styles.typeBtnText}>
              {item} ({item === 'Manga' ? 'Sağdan Sola' : 'Soldan Sağa'})
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>Seri Başlığı</Text>
      <TextInput
        style={styles.input}
        placeholder="Örn: Berserk Cilt 1"
        placeholderTextColor="#6B7280"
        value={title}
        onChangeText={setTitle}
      />

      <Text style={styles.label}>Yazar / Çizer</Text>
      <TextInput
        style={styles.input}
        placeholder="Yazar adı"
        placeholderTextColor="#6B7280"
        value={author}
        onChangeText={setAuthor}
      />

      <Text style={styles.label}>Özet</Text>
     <TextInput
        style={[styles.input, styles.textArea]}
        multiline
        placeholder="Kısa açıklama..."
        placeholderTextColor="#6B7280"
        value={synopsis}
        onChangeText={setSynopsis}
      />

      <TouchableOpacity style={styles.pickerButton} onPress={pickCover}>
        <Text style={styles.pickerButtonText}>
          {coverUri ? '✓ Kapak Görseli Seçildi' : 'Kapak Görseli Seç'}
        </Text>
      </TouchableOpacity>
      {coverUri ? <Image source={{ uri: coverUri }} style={styles.previewCover} /> : null}

      <TouchableOpacity style={styles.pickerButton} onPress={pickPages}>
        <Text style={styles.pickerButtonText}>
          {pages.length > 0
            ? `✓ ${pages.length} Sayfa Seçildi`
            : '1. Bölüm Sayfalarını Seç (Çoklu Seçim)'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.saveButton} onPress={handleSave}>
        <Text style={styles.saveButtonText}>Kütüphaneye Kaydet</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  textArea: { height: 80 },
  container: { flex: 1, backgroundColor: '#0E0E12' },
  content: { padding: 16, gap: 10 },
  label: { color: '#D1D5DB', fontSize: 13, fontWeight: '600', marginTop: 6 },
  typeRow: { flexDirection: 'row', gap: 8 },
  typeBtn: {
    flex: 1,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#18181F',
    borderWidth: 1,
    borderColor: '#262630',
    alignItems: 'center',
  },
  typeBtnActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  typeBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  input: {
    backgroundColor: '#18181F',
    color: '#FFFFFF',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#262630',
  },
  pickerButton: {
    marginTop: 8,
    backgroundColor: '#1F2937',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#374151',
  },
  pickerButtonText: { color: '#7CC4FA', fontWeight: '700' },
  previewCover: { width: 100, height: 140, borderRadius: 8, alignSelf: 'center', marginTop: 6 },
  saveButton: {
    marginTop: 18,
    backgroundColor: '#16A34A',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  saveButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});