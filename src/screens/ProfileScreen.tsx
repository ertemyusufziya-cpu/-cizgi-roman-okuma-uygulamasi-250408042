import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { getAuthErrorMessage, useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/AppNavigator';
import {
  getAllReadingProgress,
  getFavoriteIds,
} from '../services/mangaStorage';

type Props = NativeStackScreenProps<RootStackParamList, 'Profile'>;

export default function ProfileScreen({ navigation }: Props) {
  const {
    user,
    profile,
    isAdmin,
    loading,
    logout,
    updateProfileInfo,
    refreshProfile,
  } = useAuth();

  const [usernameInput, setUsernameInput] = useState('');
  const [bioInput, setBioInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [progressCount, setProgressCount] = useState(0);
  const [favoriteCount, setFavoriteCount] = useState(0);

  useEffect(() => {
    setUsernameInput(profile?.username ?? '');
    setBioInput(profile?.bio ?? '');
  }, [profile]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        const [progressMap, favIds] = await Promise.all([
          getAllReadingProgress(),
          getFavoriteIds(),
        ]);
        if (!active) return;
        setProgressCount(Object.keys(progressMap).length);
        setFavoriteCount(favIds.length);
      })();
      if (user) {
        refreshProfile();
      }
      return () => {
        active = false;
      };
    }, [user, refreshProfile]),
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const [progressMap, favIds] = await Promise.all([
        getAllReadingProgress(),
        getFavoriteIds(),
      ]);
      if (user) {
        await refreshProfile();
      }
      setProgressCount(Object.keys(progressMap).length);
      setFavoriteCount(favIds.length);
    } finally {
      setRefreshing(false);
    }
  }, [user, refreshProfile]);

  const handleSave = async () => {
    if (usernameInput.trim().length < 3) {
      Alert.alert('Eksik Bilgi', 'Kullanıcı adı en az 3 karakter olmalıdır.');
      return;
    }

    setSaving(true);
    try {
      await updateProfileInfo({
        username: usernameInput,
        bio: bioInput,
      });
      Alert.alert('Kaydedildi', 'Profil bilgileriniz güncellendi.');
    } catch (err) {
      Alert.alert('Hata', getAuthErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    Alert.alert('Çıkış Yap', 'Hesabınızdan çıkış yapmak istiyor musunuz?', [
      { text: 'İptal', style: 'cancel' },
      {
        text: 'Çıkış Yap',
        style: 'destructive',
        onPress: async () => {
          try {
            await logout();
          } catch (err) {
            Alert.alert('Hata', getAuthErrorMessage(err));
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#3B82F6" />
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.center}>
        <View style={styles.guestCard}>
          <Text style={styles.guestTitle}>Oturum Açmadınız</Text>
          <Text style={styles.guestSubtitle}>
            Puan vermek, yorum yazmak ve profilinizi özelleştirmek için giriş
            yapın veya hesap oluşturun.
          </Text>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => navigation.navigate('Auth')}
          >
            <Text style={styles.primaryBtnText}>Giriş Yap / Kayıt Ol</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const displayName = profile?.username || user.displayName || 'Kullanıcı';
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={handleRefresh}
          tintColor="#3B82F6"
          colors={['#3B82F6']}
        />
      }
    >
      <View style={styles.headerCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>
        <View style={styles.headerInfo}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>
              {displayName}
            </Text>
            <View style={[styles.roleBadge, isAdmin && styles.adminBadge]}>
              <Text style={[styles.roleText, isAdmin && styles.adminText]}>
                {isAdmin ? 'ADMIN' : 'ÜYE'}
              </Text>
            </View>
          </View>
          <Text style={styles.email} numberOfLines={1}>
            {profile?.email || user.email}
          </Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={styles.statValue}>{progressCount}</Text>
          <Text style={styles.statLabel}>Okunan</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statValue}>{favoriteCount}</Text>
          <Text style={styles.statLabel}>Favori</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statValue}>{isAdmin ? 'Admin' : 'Üye'}</Text>
          <Text style={styles.statLabel}>Yetki</Text>
        </View>
      </View>

      {isAdmin && (
        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.adminShortcut}
          onPress={() => navigation.navigate('Admin')}
        >
          <View>
            <Text style={styles.adminShortcutTitle}>Yönetici Paneli</Text>
            <Text style={styles.adminShortcutSub}>
              Seri ekle, düzenle, üye rolleri ve yorum moderasyonu
            </Text>
          </View>
          <Text style={styles.adminArrow}>›</Text>
        </TouchableOpacity>
      )}

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Profil Bilgileri</Text>

        <Text style={styles.label}>Kullanıcı Adı</Text>
        <TextInput
          style={styles.input}
          value={usernameInput}
          onChangeText={setUsernameInput}
          placeholder="Kullanıcı adınız"
          placeholderTextColor="#64748B"
          maxLength={30}
        />

        <Text style={styles.label}>Biyografi</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={bioInput}
          onChangeText={setBioInput}
          placeholder="Favori türlerin veya kısa bir tanıtım..."
          placeholderTextColor="#64748B"
          multiline
          maxLength={240}
        />

        <TouchableOpacity
          style={[styles.primaryBtn, saving && styles.disabled]}
          disabled={saving}
          onPress={handleSave}
        >
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>Kaydet</Text>
          )}
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
        <Text style={styles.logoutText}>Çıkış Yap</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0D12' },
  content: { padding: 16, paddingBottom: 36 },
  center: {
    flex: 1,
    backgroundColor: '#0B0D12',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  guestCard: {
    width: '100%',
    backgroundColor: '#131720',
    borderRadius: 16,
    padding: 22,
    borderWidth: 1,
    borderColor: '#1E2534',
  },
  guestTitle: { color: '#F8FAFC', fontSize: 19, fontWeight: '700' },
  guestSubtitle: {
    color: '#94A3B8',
    fontSize: 13,
    marginTop: 8,
    marginBottom: 16,
    lineHeight: 20,
  },
  headerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#131720',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1E2534',
    gap: 14,
  },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#3B82F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 24, fontWeight: '700' },
  headerInfo: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { color: '#F8FAFC', fontSize: 18, fontWeight: '700', flexShrink: 1 },
  roleBadge: {
    backgroundColor: '#1E293B',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  adminBadge: { backgroundColor: '#78350F' },
  roleText: { color: '#94A3B8', fontSize: 10, fontWeight: '700' },
  adminText: { color: '#FDE68A' },
  email: { color: '#94A3B8', fontSize: 13, marginTop: 4 },
  statsRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  statBox: {
    flex: 1,
    backgroundColor: '#131720',
    borderRadius: 13,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1E2534',
  },
  statValue: { color: '#F8FAFC', fontSize: 17, fontWeight: '700' },
  statLabel: { color: '#94A3B8', fontSize: 11, marginTop: 3 },
  adminShortcut: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#261D0D',
    borderRadius: 14,
    padding: 15,
    borderWidth: 1,
    borderColor: '#854D0E',
  },
  adminShortcutTitle: { color: '#FDE68A', fontSize: 15, fontWeight: '700' },
  adminShortcutSub: { color: '#D6B97A', fontSize: 12, marginTop: 2 },
  adminArrow: { color: '#FBBF24', fontSize: 26, fontWeight: '600', paddingLeft: 10 },
  sectionCard: {
    backgroundColor: '#131720',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1E2534',
    marginTop: 12,
  },
  sectionTitle: { color: '#F8FAFC', fontSize: 16, fontWeight: '700' },
  label: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#0B0D12',
    color: '#F8FAFC',
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#252E42',
    fontSize: 14,
  },
  textArea: { minHeight: 82, textAlignVertical: 'top' },
  primaryBtn: {
    marginTop: 16,
    backgroundColor: '#3B82F6',
    paddingVertical: 13,
    borderRadius: 11,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  disabled: { opacity: 0.65 },
  logoutBtn: {
    marginTop: 14,
    backgroundColor: '#2A1418',
    borderWidth: 1,
    borderColor: '#7F1D1D',
    paddingVertical: 13,
    borderRadius: 11,
    alignItems: 'center',
  },
  logoutText: { color: '#FCA5A5', fontSize: 14, fontWeight: '700' },
});

