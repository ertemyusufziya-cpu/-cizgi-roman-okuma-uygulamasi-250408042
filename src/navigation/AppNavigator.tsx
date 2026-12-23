import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { NavigationContainer, useNavigation } from '@react-navigation/native';
import {
  NativeStackNavigationProp,
  createNativeStackNavigator,
} from '@react-navigation/native-stack';
import { AuthProvider, useAuth } from '../context/AuthContext';
import AddSeriesScreen from '../screens/AddSeriesScreen';
import AdminScreen from '../screens/AdminScreen';
import AuthScreen from '../screens/AuthScreen';
import DetailScreen from '../screens/DetailScreen';
import LibraryScreen from '../screens/LibraryScreen';
import ProfileScreen from '../screens/ProfileScreen';
import ReaderScreen from '../screens/ReaderScreen';
import { Chapter, MangaSeries } from '../types/manga';

export type RootStackParamList = {
  Library: undefined;
  Detail: { series: MangaSeries };
  Reader: { series: MangaSeries; chapter: Chapter; initialPageIndex?: number };
  AddSeries: undefined;
  Auth: undefined;
  Profile: undefined;
  Admin: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

function LibraryHeaderRight() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user, isAdmin } = useAuth();

  return (
    <View style={styles.headerActions}>
      {isAdmin && (
        <TouchableOpacity
          onPress={() => navigation.navigate('Admin')}
          style={styles.adminBtn}
        >
          <Text style={styles.adminBtnText}>Admin</Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity
        onPress={() => navigation.navigate(user ? 'Profile' : 'Auth')}
        style={styles.headerBtn}
      >
        <Text style={styles.headerBtnText}>{user ? 'Profil' : 'Giriş'}</Text>
      </TouchableOpacity>
    </View>
  );
}

function renderLibraryHeaderRight() {
  return <LibraryHeaderRight />;
}

function AppRoutes() {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Library"
        screenOptions={{
          headerStyle: { backgroundColor: '#0B0D12' },
          headerTintColor: '#F8FAFC',
          headerTitleStyle: { fontWeight: '700', fontSize: 18 },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: '#0B0D12' },
        }}
      >
        <Stack.Screen
          name="Library"
          component={LibraryScreen}
          options={{
            title: 'Kütüphane',
            headerRight: renderLibraryHeaderRight,
          }}
        />

        <Stack.Screen
          name="Detail"
          component={DetailScreen}
          options={({ route }) => ({
            title: route.params.series.title,
          })}
        />

        <Stack.Screen
          name="Reader"
          component={ReaderScreen}
          options={{ headerShown: false }}
        />

        <Stack.Screen
          name="AddSeries"
          component={AddSeriesScreen}
          options={{ title: 'Seri Ekle' }}
        />

        <Stack.Screen
          name="Admin"
          component={AdminScreen}
          options={{ title: 'Yönetici Paneli' }}
        />

        <Stack.Screen
          name="Auth"
          component={AuthScreen}
          options={{ title: 'Hesap' }}
        />

        <Stack.Screen
          name="Profile"
          component={ProfileScreen}
          options={{ title: 'Profilim' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function AppNavigator() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  adminBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: '#261D0D',
    borderWidth: 1,
    borderColor: '#854D0E',
  },
  adminBtnText: {
    color: '#FDE68A',
    fontSize: 13,
    fontWeight: '700',
  },
  headerBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: '#131720',
    borderWidth: 1,
    borderColor: '#1E2534',
  },
  headerBtnText: {
    color: '#60A5FA',
    fontSize: 13,
    fontWeight: '700',
  },
});
