import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/AppNavigator';
import {
  OnlineSearchResult,
  cleanSynopsisPreview,
  importSeriesToFirestore,
  searchOnlineSeries,
} from '../services/mangadexService';
import { addCustomSeries } from '../services/mangaStorage';
import { MangaSeries, ReadingDirection, SeriesType } from '../types/manga';

type Props = NativeStackScreenProps<RootStackParamList, 'AddSeries'>;

export default function AddSeriesScreen({ navigation }: Props) {
  const { user, isAdmin, loading: authLoading } = useAuth();

  const [activeTab, setActiveTab] = useState<'online' | 'manual'>('online');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchSource, setSearchSource] = useState<'mangadex' | 'google'>(
    'mangadex',
  );
  const [googleTargetType, setGoogleTargetType] = useState<'manga' | 'comic'>(
    'comic',
  );

  const [chapterCountInput, setChapterCountInput] = useState<string>('5');
  const [downloadAll, setDownloadAll] = useState<boolean>(false);

  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<OnlineSearchResult[]>([]);
  const [sourceNotice, setSourceNotice] = useState<string | null>(null);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [importStatus, setImportStatus] = useState<string>('');
  const [importedIds, setImportedIds] = useState<string[]>([]);

  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [type, setType] = useState<SeriesType>('Manga');
  const [direction, setDirection] = useState<ReadingDirection>('rtl');
  const [synopsis, setSynopsis] = useState('');
  const [coverUri, setCoverUri] = useState<string | null>(null);
  const [pageUris, setPageUris] = useState<string[]>([]);

  const handleOpenPreview = useCallback(async (url?: string) => {
    if (!url) return;
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(
        'Bağlantı Açılamadı',
        'Önizleme bağlantısı tarayıcıda açılamadı.',
      );
    }
  }, []);

  const handleOnlineSearch = async () => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      Alert.alert('Eksik Bilgi', 'Aramak istediğiniz seri adını yazın.');
      return;
    }

    setSearching(true);
    setSourceNotice(null);
    try {
      const response = await searchOnlineSeries(trimmed, searchSource);
      setResults(response.results);
      setSourceNotice(response.notice ?? null);
      if (response.results.length === 0) {
        Alert.alert(
          'Sonuç Yok',
          'İngilizce veya Türkçe çevirisi olan uygun seri bulunamadı.',
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Arama sırasında internet bağlantınızı kontrol edin.';
      Alert.alert('Arama Hatası', msg);
    } finally {
      setSearching(false);
    }
  };

  const handleImportItem = useCallback(
    async (item: OnlineSearchResult) => {
      const parsedCount = parseInt(chapterCountInput.trim(), 10);
      if (
        item.source === 'mangadex' &&
        item.readableChapterCount !== 0 &&
        !downloadAll &&
        (!parsedCount || parsedCount < 1)
      ) {
        Alert.alert(
          'Geçersiz Bölüm Sayısı',
          'Lütfen 1 veya daha büyük bir bölüm sayısı girin ya da "Tümü" seçeneğini işaretleyin.',
        );
        return;
      }

      setImportingId(item.externalId);
      setImportStatus('Hazırlanıyor...');
      try {
        const data = await importSeriesToFirestore({
          item,
          targetType: item.source === 'mangadex' ? 'manga' : googleTargetType,
          maxChapters: downloadAll ? 0 : parsedCount,
          downloadAll,
          onProgress: progress => setImportStatus(progress.message),
        });

        setImportedIds(prev =>
          prev.includes(item.externalId) ? prev : [...prev, item.externalId],
        );

        if (data.externalOnly) {
          if (data.updatedExisting) {
            Alert.alert(
              'Katalog Kaydı Güncellendi',
              `"${data.title}" için resmi önizleme bağlantısı mevcut Firestore kaydına eklendi.`,
            );
          } else if (data.alreadyExists) {
            Alert.alert(
              'Zaten Mevcut',
              `"${data.title}" katalog kaydı zaten Firestore'da mevcut.`,
            );
          } else {
            Alert.alert(
              'Katalog Kaydı Eklendi',
              `"${data.title}" Firestore'a eklendi. Detay ekranından resmi önizlemeye gidebilir veya cihazdan bölüm ekleyebilirsiniz.`,
            );
          }
          return;
        }

        if (data.alreadyExists) {
          Alert.alert(
            'Zaten Mevcut',
            `"${data.title}" serisinin mevcut İngilizce/Türkçe bölümleri zaten Firestore'da kayıtlı.`,
          );
        } else {
          const rangeText =
            data.firstChapter !== null && data.lastChapter !== null
              ? `${data.firstChapter}. - ${data.lastChapter}. bölümler arası (${data.chaptersImported} / ${data.totalAvailable} bölüm)`
              : `${data.chaptersImported} bölüm`;
          Alert.alert(
            'Başarıyla İndirildi',
            `"${data.title}"\n${rangeText} Firestore'a kaydedildi.`,
          );
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Seri Firestore veritabanına kaydedilemedi.';
        Alert.alert('İndirme Hatası', msg);
      } finally {
        setImportingId(null);
        setImportStatus('');
      }
    },
    [googleTargetType, chapterCountInput, downloadAll],
  );

  const handlePickCover = async () => {
    const res = await launchImageLibrary({
      mediaType: 'photo',
      selectionLimit: 1,
    });
    if (res.assets && res.assets[0]?.uri) {
      setCoverUri(res.assets[0].uri);
    }
  };

  const handlePickPages = async () => {
    const res = await launchImageLibrary({
      mediaType: 'photo',
      selectionLimit: 0,
    });
    if (res.assets) {
      const uris = res.assets
        .map(a => a.uri)
        .filter((u): u is string => Boolean(u));
      setPageUris(uris);
    }
  };

  const handleSaveManual = async () => {
    if (!title.trim()) {
      Alert.alert('Eksik Bilgi', 'Lütfen seri başlığını girin.');
      return;
    }

    const pages = (
      pageUris.length > 0
        ? pageUris
        : ['https://picsum.photos/seed/custom1/800/1200']
    ).map((uri, idx) => ({
      id: `custom-p-${Date.now()}-${idx}`,
      pageNumber: idx + 1,
      imageUrl: uri,
    }));

    const newSeries: MangaSeries = {
      id: `custom-${Date.now()}`,
      title: title.trim(),
      author: author.trim() || 'Bilinmeyen Yazar',
      type,
      direction,
      coverUrl: coverUri || pages[0].imageUrl,
      synopsis: synopsis.trim() || 'Yönetici tarafından yerel cihazdan eklendi.',
      chapters: [
        {
          id: `custom-ch-${Date.now()}`,
          number: 1,
          title: '1. Bölüm',
          pages,
        },
      ],
    };

    await addCustomSeries(newSeries);
    navigation.goBack();
  };

  const renderSearchResult = useCallback(
    ({ item }: { item: OnlineSearchResult }) => {
      const isImporting = importingId === item.externalId;
      const isImported = importedIds.includes(item.externalId);
      const isExternalOnly =
        item.source === 'mangadex' && item.readableChapterCount === 0;
      const langLabel = item.languages.map(l => l.toUpperCase()).join(' • ');
      const synopsisPreview = cleanSynopsisPreview(item.synopsis);

      const sourceName =
        item.source === 'mangadex'
          ? 'MangaDex'
          : item.source === 'openlibrary'
          ? 'Open Library'
          : 'Google Books';

      const chapterBadge =
        item.source !== 'mangadex'
          ? `${sourceName} • ${langLabel}`
          : isExternalOnly
          ? `Harici Lisans (${langLabel}) • Sayfa Yok`
          : item.readableChapterCount > 0
          ? `MangaDex • ${langLabel} • ${item.readableChapterCount} Bölüm`
          : `MangaDex • ${langLabel}`;

      return (
        <View style={styles.resultCard}>
          <Image source={{ uri: item.coverUrl }} style={styles.resultCover} />
          <View style={styles.resultBody}>
            <View>
              <Text
                style={[
                  styles.sourceBadge,
                  isExternalOnly && styles.sourceBadgeWarn,
                  item.source === 'openlibrary' && styles.sourceBadgeAlt,
                ]}
              >
                {chapterBadge}
              </Text>
              <Text style={styles.resultTitle} numberOfLines={2}>
                {item.title}
              </Text>
              <Text style={styles.resultAuthor} numberOfLines={1}>
                {item.author}
              </Text>
              {Boolean(synopsisPreview) && (
                <Text style={styles.resultSynopsis} numberOfLines={2}>
                  {synopsisPreview}
                </Text>
              )}
            </View>

            <View>
              <TouchableOpacity
                style={[
                  styles.importBtn,
                  (isExternalOnly || item.source !== 'mangadex') &&
                    styles.importBtnCatalog,
                  isImported && styles.importBtnDone,
                  isImporting && styles.importBtnDisabled,
                ]}
                disabled={Boolean(importingId)}
                onPress={() => handleImportItem(item)}
              >
                {isImporting ? (
                  <View style={styles.importingRow}>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <Text style={styles.importBtnText} numberOfLines={1}>
                      {` ${importStatus || 'Kaydediliyor...'}`}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.importBtnText}>
                    {isImported
                      ? '✓ Eklendi (Eksikleri Tamamla)'
                      : isExternalOnly || item.source !== 'mangadex'
                      ? '+ Katalog Olarak Ekle'
                      : downloadAll
                      ? '+ Tüm Bölümleri Ekle'
                      : "+ Firestore'a İndir"}
                  </Text>
                )}
              </TouchableOpacity>

              {Boolean(item.previewUrl) && (
                <TouchableOpacity
                  style={styles.previewBtn}
                  onPress={() => handleOpenPreview(item.previewUrl)}
                >
                  <Text style={styles.previewBtnText}>Önizle ↗</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      );
    },
    [
      importingId,
      importStatus,
      importedIds,
      handleImportItem,
      handleOpenPreview,
      downloadAll,
    ],
  );

  const renderEmptyList = useCallback(() => {
    if (searching) return null;
    return (
      <Text style={styles.emptySearchText}>
        MangaDex üzerinden doğrudan okunabilir bölümleri indirebilir veya Google
        Books / Open Library üzerinden katalog ve önizleme kaydı ekleyebilirsin.
      </Text>
    );
  }, [searching]);

  if (authLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#3B82F6" />
      </View>
    );
  }

  if (!isAdmin) {
    return (
      <View style={styles.center}>
        <View style={styles.lockedCard}>
          <Text style={styles.lockedBadge}>YETKİ GEREKLİ</Text>
          <Text style={styles.lockedTitle}>Sadece Yöneticiler</Text>
          <Text style={styles.lockedSub}>
            Kütüphaneye yeni seri eklemek için yönetici (admin) hesabı
            gereklidir.
          </Text>
          <TouchableOpacity
            style={styles.saveBtn}
            onPress={() =>
              user ? navigation.goBack() : navigation.replace('Auth')
            }
          >
            <Text style={styles.saveBtnText}>
              {user ? 'Geri Dön' : 'Giriş Yap'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'online' && styles.tabBtnActive]}
          onPress={() => setActiveTab('online')}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === 'online' && styles.tabTextActive,
            ]}
          >
            İnternetten Ara
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'manual' && styles.tabBtnActive]}
          onPress={() => setActiveTab('manual')}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === 'manual' && styles.tabTextActive,
            ]}
          >
            Cihazdan Ekle
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'online' ? (
        <View style={styles.onlineWrapper}>
          <View style={styles.searchPanel}>
            <View style={styles.chipRow}>
              <TouchableOpacity
                style={[
                  styles.chip,
                  searchSource === 'mangadex' && styles.chipActive,
                ]}
                onPress={() => {
                  setSearchSource('mangadex');
                  setSourceNotice(null);
                }}
              >
                <Text style={styles.chipText}>MangaDex (TR/EN)</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.chip,
                  searchSource === 'google' && styles.chipActive,
                ]}
                onPress={() => {
                  setSearchSource('google');
                  setSourceNotice(null);
                }}
              >
                <Text style={styles.chipText}>Google Books</Text>
              </TouchableOpacity>
            </View>

            {searchSource === 'mangadex' ? (
              <View style={styles.optionRow}>
                <Text style={styles.optionLabel}>Bölüm Limiti:</Text>
                <TextInput
                  style={[
                    styles.countInput,
                    downloadAll && styles.countInputDisabled,
                  ]}
                  value={downloadAll ? '' : chapterCountInput}
                  onFocus={() => setDownloadAll(false)}
                  onChangeText={text => {
                    setDownloadAll(false);
                    setChapterCountInput(text.replace(/[^0-9]/g, ''));
                  }}
                  placeholder={downloadAll ? 'Tümü' : '5'}
                  placeholderTextColor="#64748B"
                  keyboardType="number-pad"
                  maxLength={4}
                />
                <TouchableOpacity
                  style={[
                    styles.smallPill,
                    downloadAll && styles.smallPillActive,
                  ]}
                  onPress={() => setDownloadAll(prev => !prev)}
                >
                  <Text style={styles.smallPillText}>
                    {downloadAll ? '✓ Tümü' : 'Tümü'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View>
                <View style={styles.optionRow}>
                  <Text style={styles.optionLabel}>Tür:</Text>
                  <TouchableOpacity
                    style={[
                      styles.smallPill,
                      googleTargetType === 'comic' && styles.smallPillActive,
                    ]}
                    onPress={() => setGoogleTargetType('comic')}
                  >
                    <Text style={styles.smallPillText}>Çizgi Roman</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.smallPill,
                      googleTargetType === 'manga' && styles.smallPillActive,
                    ]}
                    onPress={() => setGoogleTargetType('manga')}
                  >
                    <Text style={styles.smallPillText}>Manga</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.sourceHint}>
                  Google Books ve Open Library yalnızca katalog ve resmi
                  önizleme bağlantısı sağlar. Okunabilir bölüm indirmek için
                  MangaDex (TR/EN) sekmesini kullanın.
                </Text>
              </View>
            )}

            <View style={styles.searchBarRow}>
              <TextInput
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={
                  searchSource === 'mangadex'
                    ? 'Örn: Sousou no Frieren, Blue Lock...'
                    : 'Örn: Batman, Sandman, Watchmen...'
                }
                placeholderTextColor="#64748B"
                returnKeyType="search"
                onSubmitEditing={handleOnlineSearch}
              />
              <TouchableOpacity
                style={styles.searchActionBtn}
                onPress={handleOnlineSearch}
                disabled={searching}
              >
                {searching ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.searchActionText}>Ara</Text>
                )}
              </TouchableOpacity>
            </View>

            {sourceNotice && (
              <View style={styles.noticeBox}>
                <Text style={styles.noticeText}>{sourceNotice}</Text>
              </View>
            )}
          </View>

          <FlatList
            data={results}
            keyExtractor={item => `${item.source}-${item.externalId}`}
            renderItem={renderSearchResult}
            contentContainerStyle={styles.resultsList}
            ListEmptyComponent={renderEmptyList}
            keyboardShouldPersistTaps="handled"
          />
        </View>
      ) : (
        <ScrollView
          style={styles.manualScroll}
          contentContainerStyle={styles.manualContent}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.localHint}>
            Galeriden seçilen görseller yalnızca bu cihazda geçerli olduğu için
            yerel kütüphaneye kaydedilir.
          </Text>

          <Text style={styles.label}>Seri Başlığı *</Text>
          <TextInput
            style={styles.input}
            placeholder="Örn: Berserk"
            placeholderTextColor="#64748B"
            value={title}
            onChangeText={setTitle}
          />

          <Text style={styles.label}>Yazar / Mangaka</Text>
          <TextInput
            style={styles.input}
            placeholder="Örn: Kentaro Miura"
            placeholderTextColor="#64748B"
            value={author}
            onChangeText={setAuthor}
          />

          <Text style={styles.label}>Tür</Text>
          <View style={styles.chipRow}>
            {(['Manga', 'Çizgi Roman'] as SeriesType[]).map(item => (
              <TouchableOpacity
                key={item}
                style={[styles.chip, type === item && styles.chipActive]}
                onPress={() => {
                  setType(item);
                  setDirection(item === 'Manga' ? 'rtl' : 'ltr');
                }}
              >
                <Text style={styles.chipText}>{item}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Okuma Yönü</Text>
          <View style={styles.chipRow}>
            <TouchableOpacity
              style={[styles.chip, direction === 'rtl' && styles.chipActive]}
              onPress={() => setDirection('rtl')}
            >
              <Text style={styles.chipText}>Sağdan Sola</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.chip, direction === 'ltr' && styles.chipActive]}
              onPress={() => setDirection('ltr')}
            >
              <Text style={styles.chipText}>Soldan Sağa</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Özet</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Kısa açıklama..."
            placeholderTextColor="#64748B"
            value={synopsis}
            onChangeText={setSynopsis}
            multiline
          />

          <TouchableOpacity style={styles.pickerBtn} onPress={handlePickCover}>
            <Text style={styles.pickerBtnText}>
              {coverUri
                ? '✓ Kapak Görseli Seçildi'
                : '+ Galeriden Kapak Görseli Seç'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.pickerBtn} onPress={handlePickPages}>
            <Text style={styles.pickerBtnText}>
              {pageUris.length > 0
                ? `✓ ${pageUris.length} Sayfa Seçildi`
                : '+ Galeriden 1. Bölüm Sayfalarını Seç'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.saveBtn} onPress={handleSaveManual}>
            <Text style={styles.saveBtnText}>Seriyi Kaydet</Text>
          </TouchableOpacity>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0D12' },
  center: {
    flex: 1,
    backgroundColor: '#0B0D12',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  lockedCard: {
    width: '100%',
    backgroundColor: '#131720',
    borderRadius: 16,
    padding: 22,
    borderWidth: 1,
    borderColor: '#1E2534',
  },
  lockedBadge: {
    color: '#FBBF24',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  lockedTitle: { color: '#F8FAFC', fontSize: 20, fontWeight: '700', marginTop: 6 },
  lockedSub: { color: '#94A3B8', fontSize: 13, marginTop: 6, lineHeight: 20 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#131720',
    padding: 4,
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1E2534',
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  tabBtnActive: { backgroundColor: '#3B82F6' },
  tabText: { color: '#94A3B8', fontSize: 13, fontWeight: '600' },
  tabTextActive: { color: '#FFFFFF', fontWeight: '700' },
  onlineWrapper: { flex: 1 },
  searchPanel: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#161B26',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  optionLabel: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  sourceHint: {
    color: '#94A3B8',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 8,
  },
  countInput: {
    width: 72,
    backgroundColor: '#131720',
    color: '#F8FAFC',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#3B82F6',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  countInputDisabled: {
    borderColor: '#1E2534',
    opacity: 0.55,
  },
  smallPill: {
    backgroundColor: '#131720',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#1E2534',
  },
  smallPillActive: { backgroundColor: '#1D4ED8', borderColor: '#3B82F6' },
  smallPillText: { color: '#F8FAFC', fontSize: 12, fontWeight: '600' },
  searchBarRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  searchInput: {
    flex: 1,
    backgroundColor: '#131720',
    color: '#F8FAFC',
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#252E42',
    fontSize: 14,
  },
  searchActionBtn: {
    backgroundColor: '#3B82F6',
    paddingHorizontal: 20,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchActionText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  noticeBox: {
    marginTop: 10,
    backgroundColor: '#261D0D',
    borderWidth: 1,
    borderColor: '#854D0E',
    borderRadius: 10,
    padding: 10,
  },
  noticeText: { color: '#FDE68A', fontSize: 12, lineHeight: 17 },
  resultsList: { padding: 16, paddingBottom: 32 },
  emptySearchText: {
    color: '#94A3B8',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 40,
    lineHeight: 20,
    paddingHorizontal: 16,
  },
  resultCard: {
    flexDirection: 'row',
    backgroundColor: '#131720',
    borderRadius: 14,
    padding: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#1E2534',
    gap: 12,
  },
  resultCover: {
    width: 82,
    height: 118,
    borderRadius: 9,
    backgroundColor: '#1B2130',
  },
  resultBody: { flex: 1, justifyContent: 'space-between' },
  sourceBadge: { color: '#60A5FA', fontSize: 11, fontWeight: '700' },
  sourceBadgeWarn: { color: '#FBBF24' },
  sourceBadgeAlt: { color: '#34D399' },
  resultTitle: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '700',
    marginTop: 2,
  },
  resultAuthor: { color: '#94A3B8', fontSize: 12, marginTop: 2 },
  resultSynopsis: {
    color: '#CBD5E1',
    fontSize: 12,
    marginTop: 4,
    lineHeight: 16,
  },
  importBtn: {
    marginTop: 8,
    backgroundColor: '#3B82F6',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 9,
    alignItems: 'center',
  },
  importBtnCatalog: { backgroundColor: '#252E42' },
  importingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  importBtnDone: { backgroundColor: '#065F46' },
  importBtnDisabled: { opacity: 0.75 },
  importBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  previewBtn: {
    marginTop: 6,
    backgroundColor: '#0F172A',
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#38BDF8',
    alignItems: 'center',
  },
  previewBtnText: { color: '#7CC4FA', fontSize: 12, fontWeight: '700' },
  manualScroll: { flex: 1 },
  manualContent: { padding: 16, paddingBottom: 40 },
  localHint: {
    color: '#94A3B8',
    fontSize: 12,
    lineHeight: 18,
    backgroundColor: '#131720',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1E2534',
  },
  label: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 14,
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#131720',
    color: '#F8FAFC',
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#252E42',
  },
  textArea: { height: 84, textAlignVertical: 'top' },
  chipRow: { flexDirection: 'row', gap: 8 },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: '#131720',
    borderWidth: 1,
    borderColor: '#1E2534',
  },
  chipActive: { backgroundColor: '#3B82F6', borderColor: '#3B82F6' },
  chipText: { color: '#F8FAFC', fontSize: 12, fontWeight: '600' },
  pickerBtn: {
    marginTop: 14,
    backgroundColor: '#131720',
    padding: 13,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#3B82F6',
    alignItems: 'center',
  },
  pickerBtnText: { color: '#60A5FA', fontSize: 14, fontWeight: '600' },
  saveBtn: {
    marginTop: 20,
    backgroundColor: '#3B82F6',
    paddingVertical: 13,
    borderRadius: 11,
    alignItems: 'center',
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
