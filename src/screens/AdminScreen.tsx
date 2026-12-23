import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/AppNavigator';
import {
  AdminCommentItem,
  AdminUserItem,
  deleteCommentFromCloud,
  deleteSeriesCascadeFromCloud,
  fetchAllCommentsForAdmin,
  fetchAllSeriesFromCloud,
  fetchAllUsersFromCloud,
  updateSeriesInCloud,
  updateUserRoleInCloud,
} from '../services/firestoreService';
import { MangaSeries, ReadingDirection, SeriesType } from '../types/manga';

type Props = NativeStackScreenProps<RootStackParamList, 'Admin'>;
type AdminTab = 'series' | 'users' | 'comments';

export default function AdminScreen({ navigation }: Props) {
  const { user, isAdmin, loading: authLoading } = useAuth();

  const [activeTab, setActiveTab] = useState<AdminTab>('series');
  const [seriesList, setSeriesList] = useState<MangaSeries[]>([]);
  const [usersList, setUsersList] = useState<AdminUserItem[]>([]);
  const [commentsList, setCommentsList] = useState<AdminCommentItem[]>([]);
  const [filterText, setFilterText] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [editingSeries, setEditingSeries] = useState<MangaSeries | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAuthor, setEditAuthor] = useState('');
  const [editType, setEditType] = useState<SeriesType>('Manga');
  const [editDirection, setEditDirection] = useState<ReadingDirection>('rtl');
  const [editSynopsis, setEditSynopsis] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const loadDashboard = useCallback(
    async (isPull = false) => {
      if (!isAdmin) return;
      if (isPull) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const [sRes, uRes, cRes] = await Promise.allSettled([
          fetchAllSeriesFromCloud(),
          fetchAllUsersFromCloud(),
          fetchAllCommentsForAdmin(),
        ]);

        if (sRes.status === 'fulfilled') setSeriesList(sRes.value);
        if (uRes.status === 'fulfilled') setUsersList(uRes.value);
        if (cRes.status === 'fulfilled') setCommentsList(cRes.value);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAdmin],
  );

  useFocusEffect(
    useCallback(() => {
      loadDashboard(false);
    }, [loadDashboard]),
  );

  const totalChapters = useMemo(
    () =>
      seriesList.reduce(
        (sum, s) => sum + (Array.isArray(s.chapters) ? s.chapters.length : 0),
        0,
      ),
    [seriesList],
  );

  const filteredSeries = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return seriesList;
    return seriesList.filter(
      s =>
        s.title.toLowerCase().includes(q) || s.author.toLowerCase().includes(q),
    );
  }, [seriesList, filterText]);

  const openEditModal = useCallback((series: MangaSeries) => {
    setEditingSeries(series);
    setEditTitle(series.title);
    setEditAuthor(series.author);
    setEditType(series.type);
    setEditDirection(series.direction);
    setEditSynopsis(series.synopsis);
  }, []);

  const handleSaveEdit = useCallback(async () => {
    if (!editingSeries) return;
    if (!editTitle.trim()) {
      Alert.alert('Eksik Bilgi', 'Seri başlığı boş bırakılamaz.');
      return;
    }

    setSavingEdit(true);
    try {
      await updateSeriesInCloud(editingSeries.id, {
        title: editTitle.trim(),
        author: editAuthor.trim() || 'Bilinmeyen Yazar',
        type: editType,
        direction: editDirection,
        synopsis: editSynopsis.trim(),
      });
      setEditingSeries(null);
      await loadDashboard(true);
    } catch {
      Alert.alert('Hata', 'Seri bilgileri güncellenemedi.');
    } finally {
      setSavingEdit(false);
    }
  }, [
    editingSeries,
    editTitle,
    editAuthor,
    editType,
    editDirection,
    editSynopsis,
    loadDashboard,
  ]);

  const handleDeleteSeries = useCallback((series: MangaSeries) => {
    Alert.alert(
      'Seriyi Sil',
      `"${series.title}" serisi tüm bölümleri, yorumları ve puanlarıyla kalıcı olarak silinecek.`,
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Kalıcı Olarak Sil',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteSeriesCascadeFromCloud(series.id);
              setSeriesList(prev => prev.filter(s => s.id !== series.id));
              setCommentsList(prev =>
                prev.filter(c => c.seriesId !== series.id),
              );
            } catch {
              Alert.alert('Hata', 'Seri silinemedi. Firestore kurallarını kontrol et.');
            }
          },
        },
      ],
    );
  }, []);

  const handleToggleUserRole = useCallback(
    (target: AdminUserItem) => {
      if (target.uid === user?.uid) {
        Alert.alert(
          'İşlem Engellendi',
          'Kendi yönetici yetkini bu panelden kaldıramazsın.',
        );
        return;
      }

      const nextRole = target.role === 'admin' ? 'user' : 'admin';
      const label = nextRole === 'admin' ? 'Admin' : 'Üye';

      Alert.alert(
        'Yetkiyi Değiştir',
        `${target.username} kullanıcısının rolü "${label}" olarak güncellensin mi?`,
        [
          { text: 'İptal', style: 'cancel' },
          {
            text: 'Güncelle',
            onPress: async () => {
              try {
                await updateUserRoleInCloud(target.uid, nextRole);
                setUsersList(prev =>
                  prev.map(u =>
                    u.uid === target.uid ? { ...u, role: nextRole } : u,
                  ),
                );
              } catch {
                Alert.alert('Hata', 'Kullanıcı rolü güncellenemedi.');
              }
            },
          },
        ],
      );
    },
    [user?.uid],
  );

  const handleDeleteComment = useCallback((comment: AdminCommentItem) => {
    Alert.alert('Yorumu Sil', 'Bu yorum kalıcı olarak silinsin mi?', [
      { text: 'İptal', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteCommentFromCloud({
              seriesId: comment.seriesId,
              chapterId: comment.chapterId,
              commentId: comment.id,
            });
            setCommentsList(prev =>
              prev.filter(
                c =>
                  !(
                    c.id === comment.id &&
                    c.seriesId === comment.seriesId &&
                    c.chapterId === comment.chapterId
                  ),
              ),
            );
          } catch {
            Alert.alert('Hata', 'Yorum silinemedi.');
          }
        },
      },
    ]);
  }, []);

  const renderSeriesItem = useCallback(
    ({ item }: { item: MangaSeries }) => (
      <View style={styles.rowCard}>
        <Image source={{ uri: item.coverUrl }} style={styles.thumb} />
        <View style={styles.rowBody}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={styles.rowSub} numberOfLines={1}>
            {item.type} • {item.chapters.length} bölüm • {item.author}
          </Text>
          <View style={styles.rowActions}>
            <TouchableOpacity
              style={styles.actionNeutral}
              onPress={() => navigation.navigate('Detail', { series: item })}
            >
              <Text style={styles.actionNeutralText}>Aç</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionPrimary}
              onPress={() => openEditModal(item)}
            >
              <Text style={styles.actionPrimaryText}>Düzenle</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionDanger}
              onPress={() => handleDeleteSeries(item)}
            >
              <Text style={styles.actionDangerText}>Sil</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    ),
    [navigation, openEditModal, handleDeleteSeries],
  );

  const renderUserItem = useCallback(
    ({ item }: { item: AdminUserItem }) => {
      const isSelf = item.uid === user?.uid;
      return (
        <View style={styles.rowCard}>
          <View style={styles.userAvatar}>
            <Text style={styles.userAvatarText}>
              {item.username.charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={styles.rowBody}>
            <View style={styles.userHead}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {item.username}
                {isSelf ? ' (Sen)' : ''}
              </Text>
              <View
                style={[
                  styles.rolePill,
                  item.role === 'admin' && styles.rolePillAdmin,
                ]}
              >
                <Text
                  style={[
                    styles.rolePillText,
                    item.role === 'admin' && styles.rolePillTextAdmin,
                  ]}
                >
                  {item.role === 'admin' ? 'ADMIN' : 'ÜYE'}
                </Text>
              </View>
            </View>
            <Text style={styles.rowSub} numberOfLines={1}>
              {item.email}
            </Text>
            {!isSelf && (
              <View style={styles.rowActions}>
                <TouchableOpacity
                  style={styles.actionNeutral}
                  onPress={() => handleToggleUserRole(item)}
                >
                  <Text style={styles.actionNeutralText}>
                    {item.role === 'admin' ? 'Üye Yap' : 'Admin Yap'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      );
    },
    [user?.uid, handleToggleUserRole],
  );

  const renderCommentItem = useCallback(
    ({ item }: { item: AdminCommentItem }) => (
      <View style={styles.commentCard}>
        <View style={styles.commentHead}>
          <Text style={styles.commentUser}>{item.username}</Text>
          <TouchableOpacity onPress={() => handleDeleteComment(item)}>
            <Text style={styles.deleteLink}>Sil</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.commentTarget} numberOfLines={1}>
          {item.seriesTitle}
          {item.chapterTitle ? ` › ${item.chapterTitle}` : ''}
          {item.isSpoiler ? ' • SPOILER' : ''}
        </Text>
        <Text style={styles.commentText}>{item.text}</Text>
      </View>
    ),
    [handleDeleteComment],
  );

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
          <Text style={styles.lockedBadge}>ERİŞİM ENGELLENDİ</Text>
          <Text style={styles.lockedTitle}>Yönetici Yetkisi Gerekli</Text>
          <Text style={styles.lockedSub}>
            Bu panel yalnızca admin rolüne sahip hesaplar tarafından
            görüntülenebilir.
          </Text>
          <TouchableOpacity
            style={styles.primaryFullBtn}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.primaryFullText}>Geri Dön</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={styles.statVal}>{seriesList.length}</Text>
          <Text style={styles.statLbl}>Seri</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statVal}>{totalChapters}</Text>
          <Text style={styles.statLbl}>Bölüm</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statVal}>{usersList.length}</Text>
          <Text style={styles.statLbl}>Üye</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statVal}>{commentsList.length}</Text>
          <Text style={styles.statLbl}>Yorum</Text>
        </View>
      </View>

      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'series' && styles.tabBtnActive]}
          onPress={() => setActiveTab('series')}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === 'series' && styles.tabTextActive,
            ]}
          >
            Seriler
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'users' && styles.tabBtnActive]}
          onPress={() => setActiveTab('users')}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === 'users' && styles.tabTextActive,
            ]}
          >
            Üyeler
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.tabBtn,
            activeTab === 'comments' && styles.tabBtnActive,
          ]}
          onPress={() => setActiveTab('comments')}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === 'comments' && styles.tabTextActive,
            ]}
          >
            Yorumlar
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'series' && (
        <View style={styles.seriesTopActions}>
          <TextInput
            style={styles.filterInput}
            value={filterText}
            onChangeText={setFilterText}
            placeholder="Seri filtrele..."
            placeholderTextColor="#64748B"
          />
          <TouchableOpacity
            style={styles.addBtn}
            onPress={() => navigation.navigate('AddSeries')}
          >
            <Text style={styles.addBtnText}>+ Yeni Seri</Text>
          </TouchableOpacity>
        </View>
      )}

      {loading && !refreshing ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#3B82F6" />
        </View>
      ) : activeTab === 'series' ? (
        <FlatList
          data={filteredSeries}
          keyExtractor={item => item.id}
          renderItem={renderSeriesItem}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <Text style={styles.emptyText}>Kayıtlı seri bulunamadı.</Text>
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadDashboard(true)}
              tintColor="#3B82F6"
              colors={['#3B82F6']}
            />
          }
        />
      ) : activeTab === 'users' ? (
        <FlatList
          data={usersList}
          keyExtractor={item => item.uid}
          renderItem={renderUserItem}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <Text style={styles.emptyText}>Kayıtlı kullanıcı bulunamadı.</Text>
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadDashboard(true)}
              tintColor="#3B82F6"
              colors={['#3B82F6']}
            />
          }
        />
      ) : (
        <FlatList
          data={commentsList}
          keyExtractor={item =>
            `${item.seriesId}-${item.chapterId ?? 'series'}-${item.id}`
          }
          renderItem={renderCommentItem}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <Text style={styles.emptyText}>Henüz yorum yapılmamış.</Text>
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadDashboard(true)}
              tintColor="#3B82F6"
              colors={['#3B82F6']}
            />
          }
        />
      )}

      <Modal
        visible={Boolean(editingSeries)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingSeries(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.modalTitle}>Seriyi Düzenle</Text>

              <Text style={styles.label}>Başlık</Text>
              <TextInput
                style={styles.input}
                value={editTitle}
                onChangeText={setEditTitle}
                placeholderTextColor="#64748B"
              />

              <Text style={styles.label}>Yazar</Text>
              <TextInput
                style={styles.input}
                value={editAuthor}
                onChangeText={setEditAuthor}
                placeholderTextColor="#64748B"
              />

              <Text style={styles.label}>Tür</Text>
              <View style={styles.chipRow}>
                {(['Manga', 'Çizgi Roman'] as SeriesType[]).map(t => (
                  <TouchableOpacity
                    key={t}
                    style={[styles.chip, editType === t && styles.chipActive]}
                    onPress={() => {
                      setEditType(t);
                      setEditDirection(t === 'Manga' ? 'rtl' : 'ltr');
                    }}
                  >
                    <Text style={styles.chipText}>{t}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Okuma Yönü</Text>
              <View style={styles.chipRow}>
                <TouchableOpacity
                  style={[
                    styles.chip,
                    editDirection === 'rtl' && styles.chipActive,
                  ]}
                  onPress={() => setEditDirection('rtl')}
                >
                  <Text style={styles.chipText}>Sağdan Sola</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.chip,
                    editDirection === 'ltr' && styles.chipActive,
                  ]}
                  onPress={() => setEditDirection('ltr')}
                >
                  <Text style={styles.chipText}>Soldan Sağa</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.label}>Özet</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={editSynopsis}
                onChangeText={setEditSynopsis}
                multiline
                placeholderTextColor="#64748B"
              />

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => setEditingSeries(null)}
                >
                  <Text style={styles.cancelBtnText}>İptal</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.saveModalBtn, savingEdit && styles.disabled]}
                  disabled={savingEdit}
                  onPress={handleSaveEdit}
                >
                  {savingEdit ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.saveModalText}>Kaydet</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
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
  lockedBadge: { color: '#F87171', fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  lockedTitle: { color: '#F8FAFC', fontSize: 20, fontWeight: '700', marginTop: 6 },
  lockedSub: { color: '#94A3B8', fontSize: 13, marginTop: 6, lineHeight: 20 },
  primaryFullBtn: {
    marginTop: 18,
    backgroundColor: '#3B82F6',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  primaryFullText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#131720',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1E2534',
  },
  statVal: { color: '#F8FAFC', fontSize: 18, fontWeight: '700' },
  statLbl: { color: '#94A3B8', fontSize: 11, marginTop: 2 },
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
  tabBtnActive: { backgroundColor: '#F59E0B' },
  tabText: { color: '#94A3B8', fontSize: 13, fontWeight: '600' },
  tabTextActive: { color: '#0B0D12', fontWeight: '700' },
  seriesTopActions: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  filterInput: {
    flex: 1,
    backgroundColor: '#131720',
    color: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: '#1E2534',
    fontSize: 13,
  },
  addBtn: {
    backgroundColor: '#3B82F6',
    paddingHorizontal: 14,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  listContent: { padding: 16, paddingBottom: 36 },
  emptyText: { color: '#94A3B8', textAlign: 'center', marginTop: 36, fontSize: 13 },
  rowCard: {
    flexDirection: 'row',
    backgroundColor: '#131720',
    borderRadius: 13,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#1E2534',
    gap: 12,
    alignItems: 'center',
  },
  thumb: { width: 54, height: 76, borderRadius: 7, backgroundColor: '#1B2130' },
  rowBody: { flex: 1 },
  rowTitle: { color: '#F8FAFC', fontSize: 14, fontWeight: '700', flexShrink: 1 },
  rowSub: { color: '#94A3B8', fontSize: 12, marginTop: 2 },
  rowActions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  actionNeutral: {
    backgroundColor: '#1E2534',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
  },
  actionNeutralText: { color: '#E2E8F0', fontSize: 12, fontWeight: '600' },
  actionPrimary: {
    backgroundColor: '#1E3A8A',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
  },
  actionPrimaryText: { color: '#93C5FD', fontSize: 12, fontWeight: '700' },
  actionDanger: {
    backgroundColor: '#2A1418',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#7F1D1D',
  },
  actionDangerText: { color: '#FCA5A5', fontSize: 12, fontWeight: '700' },
  userAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1E293B',
    justifyContent: 'center',
    alignItems: 'center',
  },
  userAvatarText: { color: '#60A5FA', fontSize: 18, fontWeight: '700' },
  userHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rolePill: {
    backgroundColor: '#1E293B',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  rolePillAdmin: { backgroundColor: '#78350F' },
  rolePillText: { color: '#94A3B8', fontSize: 10, fontWeight: '700' },
  rolePillTextAdmin: { color: '#FDE68A' },
  commentCard: {
    backgroundColor: '#131720',
    borderRadius: 13,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#1E2534',
  },
  commentHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  commentUser: { color: '#60A5FA', fontSize: 13, fontWeight: '700' },
  deleteLink: { color: '#F87171', fontSize: 12, fontWeight: '700' },
  commentTarget: { color: '#94A3B8', fontSize: 11, marginTop: 2 },
  commentText: { color: '#E2E8F0', fontSize: 13, lineHeight: 19, marginTop: 6 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    backgroundColor: '#131720',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#252E42',
    maxHeight: '85%',
  },
  modalTitle: { color: '#F8FAFC', fontSize: 18, fontWeight: '700', marginBottom: 4 },
  label: { color: '#CBD5E1', fontSize: 12, fontWeight: '600', marginTop: 12, marginBottom: 6 },
  input: {
    backgroundColor: '#0B0D12',
    color: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#252E42',
  },
  textArea: { minHeight: 80, textAlignVertical: 'top' },
  chipRow: { flexDirection: 'row', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#0B0D12',
    borderWidth: 1,
    borderColor: '#252E42',
  },
  chipActive: { backgroundColor: '#3B82F6', borderColor: '#3B82F6' },
  chipText: { color: '#F8FAFC', fontSize: 12, fontWeight: '600' },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  cancelBtn: {
    flex: 1,
    backgroundColor: '#1E2534',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  cancelBtnText: { color: '#E2E8F0', fontSize: 14, fontWeight: '600' },
  saveModalBtn: {
    flex: 1,
    backgroundColor: '#3B82F6',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  saveModalText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  disabled: { opacity: 0.65 },
});
