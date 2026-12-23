import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  LayoutChangeEvent,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAuthErrorMessage, useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/AppNavigator';

type Props = NativeStackScreenProps<RootStackParamList, 'Auth'>;
type FieldKey = 'username' | 'email' | 'password' | 'confirm';

interface ScrollableView {
  scrollTo?: (options: { x?: number; y?: number; animated?: boolean }) => void;
}

interface FocusableInput {
  focus?: () => void;
}

export default function AuthScreen({ navigation }: Props) {
  const { login, register, resetPassword } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [containerHeight, setContainerHeight] = useState(0);

  const baseHeightRef = useRef(0);
  const cardYRef = useRef(0);
  const fieldYRef = useRef<Record<FieldKey, number>>({
    username: 0,
    email: 0,
    password: 0,
    confirm: 0,
  });

  const scrollRef = useRef<ScrollableView | null>(null);
  const emailRef = useRef<FocusableInput | null>(null);
  const passwordRef = useRef<FocusableInput | null>(null);
  const confirmRef = useRef<FocusableInput | null>(null);

  useEffect(() => {
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, e => {
      setKeyboardHeight(e.endCoordinates?.height ?? 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const handleContainerLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const h = e.nativeEvent.layout.height;
      setContainerHeight(h);
      if (keyboardHeight === 0) {
        baseHeightRef.current = h;
      }
    },
    [keyboardHeight],
  );

  // Android overlay modunda tam klavye yüksekliğini, adjustResize modunda 0 ekler
  const androidShrink =
    Platform.OS === 'android' && baseHeightRef.current > 0
      ? Math.max(0, baseHeightRef.current - containerHeight)
      : 0;
  const extraBottomPadding =
    Platform.OS === 'android' && keyboardHeight > 0
      ? Math.max(0, keyboardHeight - androidShrink) + 40
      : 32;

  const isKeyboardOpen = keyboardHeight > 0;

  const scrollToField = useCallback((field: FieldKey) => {
    setTimeout(() => {
      const targetY = Math.max(
        0,
        cardYRef.current + fieldYRef.current[field] - 28,
      );
      scrollRef.current?.scrollTo?.({ y: targetY, animated: true });
    }, 120);
  }, []);

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setError(null);
    scrollRef.current?.scrollTo?.({ y: 0, animated: true });
  };

  const handleSubmit = async () => {
    Keyboard.dismiss();
    setError(null);
    const cleanEmail = email.trim();

    if (!cleanEmail || !password) {
      setError('E-posta ve şifre alanları zorunludur.');
      return;
    }

    if (mode === 'register') {
      if (username.trim().length < 3) {
        setError('Kullanıcı adı en az 3 karakter olmalıdır.');
        return;
      }
      if (password.length < 6) {
        setError('Şifre en az 6 karakter olmalıdır.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Girilen şifreler birbiriyle eşleşmiyor.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(cleanEmail, password);
      } else {
        await register(username, cleanEmail, password);
      }

      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.replace('Profile');
      }
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Şifre sıfırlamak için önce e-posta adresinizi yazın.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await resetPassword(cleanEmail);
      Alert.alert(
        'E-posta Gönderildi',
        'Şifre sıfırlama bağlantısı e-posta adresinize gönderildi.',
      );
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      onLayout={handleContainerLayout}
    >
      <ScrollView
        ref={node => {
          scrollRef.current = node;
        }}
        contentContainerStyle={[
          styles.scrollContent,
          isKeyboardOpen && styles.scrollContentKeyboard,
          { paddingBottom: extraBottomPadding },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.segmentWrap}>
          <TouchableOpacity
            style={[styles.segmentBtn, mode === 'login' && styles.segmentActive]}
            onPress={() => switchMode('login')}
          >
            <Text
              style={[
                styles.segmentText,
                mode === 'login' && styles.segmentTextActive,
              ]}
            >
              Giriş Yap
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.segmentBtn,
              mode === 'register' && styles.segmentActive,
            ]}
            onPress={() => switchMode('register')}
          >
            <Text
              style={[
                styles.segmentText,
                mode === 'register' && styles.segmentTextActive,
              ]}
            >
              Kayıt Ol
            </Text>
          </TouchableOpacity>
        </View>

        <View
          style={styles.card}
          onLayout={e => {
            cardYRef.current = e.nativeEvent.layout.y;
          }}
        >
          <Text style={styles.title}>
            {mode === 'login' ? 'Tekrar hoş geldin' : 'Hesap oluştur'}
          </Text>

          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {mode === 'register' && (
            <View
              onLayout={e => {
                fieldYRef.current.username = e.nativeEvent.layout.y;
              }}
            >
              <Text style={styles.label}>Kullanıcı Adı</Text>
              <TextInput
                style={styles.input}
                value={username}
                onChangeText={setUsername}
                onFocus={() => scrollToField('username')}
                placeholder="Örn: MangaOkuru"
                placeholderTextColor="#64748B"
                autoCapitalize="none"
                returnKeyType="next"
                onSubmitEditing={() => emailRef.current?.focus?.()}
                maxLength={30}
              />
            </View>
          )}

          <View
            onLayout={e => {
              fieldYRef.current.email = e.nativeEvent.layout.y;
            }}
          >
            <Text style={styles.label}>E-posta</Text>
            <TextInput
              ref={node => {
                emailRef.current = node;
              }}
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              onFocus={() => scrollToField('email')}
              placeholder="ornek@mail.com"
              placeholderTextColor="#64748B"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus?.()}
            />
          </View>

          <View
            onLayout={e => {
              fieldYRef.current.password = e.nativeEvent.layout.y;
            }}
          >
            <Text style={styles.label}>Şifre</Text>
            <View style={styles.passwordRow}>
              <TextInput
                ref={node => {
                  passwordRef.current = node;
                }}
                style={styles.passwordInput}
                value={password}
                onChangeText={setPassword}
                onFocus={() => scrollToField('password')}
                placeholder="En az 6 karakter"
                placeholderTextColor="#64748B"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                returnKeyType={mode === 'register' ? 'next' : 'done'}
                onSubmitEditing={() => {
                  if (mode === 'register') {
                    confirmRef.current?.focus?.();
                  } else {
                    handleSubmit();
                  }
                }}
              />
              <TouchableOpacity
                style={styles.eyeBtn}
                onPress={() => setShowPassword(prev => !prev)}
              >
                <Text style={styles.eyeText}>
                  {showPassword ? 'Gizle' : 'Göster'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {mode === 'register' && (
            <View
              onLayout={e => {
                fieldYRef.current.confirm = e.nativeEvent.layout.y;
              }}
            >
              <Text style={styles.label}>Şifre Tekrar</Text>
              <TextInput
                ref={node => {
                  confirmRef.current = node;
                }}
                style={styles.input}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                onFocus={() => scrollToField('confirm')}
                placeholder="Şifrenizi tekrar girin"
                placeholderTextColor="#64748B"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                returnKeyType="done"
                onSubmitEditing={handleSubmit}
              />
            </View>
          )}

          <TouchableOpacity
            style={[styles.submitBtn, submitting && styles.disabled]}
            disabled={submitting}
            onPress={handleSubmit}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>
                {mode === 'login' ? 'Giriş Yap' : 'Kayıt Ol'}
              </Text>
            )}
          </TouchableOpacity>

          {mode === 'login' && (
            <TouchableOpacity
              style={styles.forgotBtn}
              disabled={submitting}
              onPress={handleResetPassword}
            >
              <Text style={styles.forgotText}>Şifremi Unuttum</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0D12' },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingTop: 20,
    justifyContent: 'center',
  },
  scrollContentKeyboard: {
    justifyContent: 'flex-start',
    paddingTop: 10,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: '#131720',
    padding: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1E2534',
    marginBottom: 14,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: 'center',
  },
  segmentActive: { backgroundColor: '#3B82F6' },
  segmentText: { color: '#94A3B8', fontSize: 14, fontWeight: '600' },
  segmentTextActive: { color: '#FFFFFF', fontWeight: '700' },
  card: {
    backgroundColor: '#131720',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#1E2534',
  },
  title: {
    color: '#F8FAFC',
    fontSize: 21,
    fontWeight: '700',
    marginBottom: 6,
    letterSpacing: -0.3,
  },
  errorBox: {
    backgroundColor: '#2A1418',
    borderWidth: 1,
    borderColor: '#7F1D1D',
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
    marginBottom: 4,
  },
  errorText: { color: '#FCA5A5', fontSize: 12, fontWeight: '600' },
  label: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 12,
    marginBottom: 6,
    letterSpacing: 0.2,
  },
  input: {
    backgroundColor: '#0B0D12',
    color: '#F8FAFC',
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#252E42',
    fontSize: 14,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0B0D12',
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#252E42',
  },
  passwordInput: {
    flex: 1,
    color: '#F8FAFC',
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  eyeBtn: { paddingHorizontal: 14, paddingVertical: 11 },
  eyeText: { color: '#60A5FA', fontSize: 12, fontWeight: '700' },
  submitBtn: {
    marginTop: 20,
    backgroundColor: '#3B82F6',
    paddingVertical: 13,
    borderRadius: 11,
    alignItems: 'center',
  },
  submitText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.65 },
  forgotBtn: { marginTop: 14, alignItems: 'center', paddingVertical: 4 },
  forgotText: { color: '#60A5FA', fontSize: 13, fontWeight: '600' },
});

