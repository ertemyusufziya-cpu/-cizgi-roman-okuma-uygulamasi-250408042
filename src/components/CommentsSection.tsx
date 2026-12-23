import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { auth } from '../services/firebase';
import {
  CommentItem,
  addCommentToCloud,
  deleteCommentFromCloud,
  subscribeToComments,
} from '../services/firestoreService';

interface MeasurableView {
  measureInWindow?: (
    callback: (x: number, y: number, width: number, height: number) => void,
  ) => void;
}

export type FormMeasureCallback = (
  rect: { y: number; height: number } | null,
) => void;

export type FormMeasureFn = (callback: FormMeasureCallback) => void;

interface CommentsSectionProps {
  seriesId: string;
  chapterId?: string;
  placeholder?: string;
  isAdmin?: boolean;
  onInputFocus?: (measureForm: FormMeasureFn) => void;
  onInputBlur?: () => void;
}

function getCommentErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const record = err as { code?: unknown; message?: unknown };
    const code = typeof record.code === 'string' ? record.code : '';
    if (code === 'permission-denied') {
      return 'Firestore yetki hatası (permission-denied). Yorum güvenlik kurallarını kontrol edin.';
    }
    if (code === 'failed-precondition') {
      return 'Firestore sorgu indeksi eksik olabilir (failed-precondition).';
    }
    if (typeof record.message === 'string' && record.message.trim().length > 0) {
      return `${fallback} (${record.message.trim()})`;
    }
  }
  return fallback;
}

export default function CommentsSection({
  seriesId,
  chapterId,
  placeholder = 'Yorum yaz...',
  isAdmin = false,
  onInputFocus,
  onInputBlur,
}: CommentsSectionProps) {
  const { user } = useAuth();
  const currentUid = user?.uid ?? auth.currentUser?.uid;

  const [comments, setComments] = useState<CommentItem[]>([]);
  const [text, setText] = useState('');
  const [isSpoiler, setIsSpoiler] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const formRef = useRef<MeasurableView | null>(null);
  const isFocusedRef = useRef(false);

  const measureForm = useCallback<FormMeasureFn>(callback => {
    const node = formRef.current;
    if (!node || typeof node.measureInWindow !== 'function') {
      callback(null);
      return;
    }
    node.measureInWindow((_x, y, _width, height) => {
      callback({ y, height });
    });
  }, []);

  const handleFocus = useCallback(() => {
    isFocusedRef.current = true;
    onInputFocus?.(measureForm);
  }, [onInputFocus, measureForm]);

  const handleBlur = useCallback(() => {
    isFocusedRef.current = false;
    onInputBlur?.();
  }, [onInputBlur]);

  const handleContentSizeChange = useCallback(() => {
    if (isFocusedRef.current) {
      onInputFocus?.(measureForm);
    }
  }, [onInputFocus, measureForm]);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    const unsub = subscribeToComments(
      seriesId,
      chapterId,
      list => {
        setComments(list);
        setLoading(false);
        setLoadError(null);
      },
      (err?: unknown) => {
        setLoading(false);
        setLoadError(getCommentErrorMessage(err, 'Yorumlar yüklenemedi.'));
      },
    );

    return () => unsub();
  }, [seriesId, chapterId]);

  const handleAddComment = useCallback(async () => {
    const trimmed = text.trim();
    if (!trimmed) return;

    const currentUser = auth.currentUser;
    if (!currentUser) {
      Alert.alert('Giriş Gerekli', 'Yorum eklemek için önce giriş yapmalısınız.');
      return;
    }

    setSubmitting(true);
    try {
      await addCommentToCloud({
        seriesId,
        chapterId,
        userId: currentUser.uid,
        username:
          currentUser.displayName ||
          currentUser.email?.split('@')[0] ||
          'Kullanıcı',
        text: trimmed,
        isSpoiler,
      });
      setText('');
      setIsSpoiler(false);
    } catch (err) {
      Alert.alert('Hata', getCommentErrorMessage(err, 'Yorum kaydedilemedi.'));
    } finally {
      setSubmitting(false);
    }
  }, [text, isSpoiler, seriesId, chapterId]);

  const handleDeleteComment = useCallback(
    (commentId: string) => {
      Alert.alert('Yorumu Sil', 'Bu yorumu silmek istediğinize emin misiniz?', [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteCommentFromCloud({ seriesId, chapterId, commentId });
            } catch (err) {
              Alert.alert(
                'Hata',
                getCommentErrorMessage(err, 'Yorum silinemedi.'),
              );
            }
          },
        },
      ]);
    },
    [seriesId, chapterId],
  );

  const toggleSpoiler = useCallback((id: string) => {
    setRevealedIds(prev => ({ ...prev, [id]: !prev[id] }));
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>
        {chapterId ? 'Bölüm Yorumları' : 'Yorumlar'} ({comments.length})
      </Text>

      <View
        ref={node => {
          formRef.current = node;
        }}
        collapsable={false}
        style={styles.form}
      >
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={setText}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onContentSizeChange={handleContentSizeChange}
          placeholder={placeholder}
          placeholderTextColor="#6B7280"
          multiline
          maxLength={600}
        />
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.spoilerBtn, isSpoiler && styles.spoilerBtnActive]}
            onPress={() => setIsSpoiler(prev => !prev)}
          >
            <Text style={styles.spoilerBtnText}>
              {isSpoiler ? '✓ Spoiler' : 'Spoiler'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.submitBtn, submitting && styles.disabled]}
            disabled={submitting}
            onPress={handleAddComment}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>Gönder</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator color="#3B82F6" style={styles.loader} />
      ) : loadError ? (
        <Text style={styles.errorText}>{loadError}</Text>
      ) : comments.length === 0 ? (
        <Text style={styles.empty}>Henüz yorum yapılmamış.</Text>
      ) : (
        comments.map(item => {
          const hidden = item.isSpoiler && !revealedIds[item.id];
          const canDelete =
            isAdmin || (Boolean(currentUid) && item.userId === currentUid);

          return (
            <View key={item.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.username}>{item.username}</Text>
                <View style={styles.headerActions}>
                  {item.isSpoiler && (
                    <TouchableOpacity onPress={() => toggleSpoiler(item.id)}>
                      <Text style={styles.spoilerTag}>
                        {hidden ? 'SPOILER • Göster' : 'SPOILER • Gizle'}
                      </Text>
                    </TouchableOpacity>
                  )}
                  {canDelete && (
                    <TouchableOpacity onPress={() => handleDeleteComment(item.id)}>
                      <Text style={styles.deleteTag}>Sil</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
              <Text style={[styles.body, hidden && styles.spoilerBlur]}>
                {hidden ? 'Bu yorum spoiler içeriyor.' : item.text}
              </Text>
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 18 },
  heading: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', marginBottom: 10 },
  form: {
    backgroundColor: '#18181F',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#262630',
    marginBottom: 12,
  },
  input: {
    color: '#FFFFFF',
    fontSize: 14,
    minHeight: 56,
    textAlignVertical: 'top',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  spoilerBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#262630',
  },
  spoilerBtnActive: { backgroundColor: '#92400E' },
  spoilerBtnText: { color: '#FDE68A', fontSize: 12, fontWeight: '700' },
  submitBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  submitText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  disabled: { opacity: 0.6 },
  loader: { marginVertical: 14 },
  empty: { color: '#9CA3AF', fontSize: 13, textAlign: 'center', paddingVertical: 12 },
  errorText: {
    color: '#FCA5A5',
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 12,
  },
  card: {
    backgroundColor: '#18181F',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#262630',
    marginBottom: 8,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  username: { color: '#7CC4FA', fontSize: 13, fontWeight: '700' },
  spoilerTag: { color: '#FBBF24', fontSize: 11, fontWeight: '700' },
  deleteTag: { color: '#F87171', fontSize: 11, fontWeight: '700' },
  body: { color: '#E5E7EB', fontSize: 13, lineHeight: 19 },
  spoilerBlur: { color: '#9CA3AF', fontStyle: 'italic' },
});
