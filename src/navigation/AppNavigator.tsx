import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Chapter, MangaSeries } from '../types/manga';
import AddSeriesScreen from '../screens/AddSeriesScreen';
import DetailScreen from '../screens/DetailScreen';
import LibraryScreen from '../screens/LibraryScreen';
import ReaderScreen from '../screens/ReaderScreen';

export type RootStackParamList = {
  Library: undefined;
  Detail: { series: MangaSeries };
  Reader: { series: MangaSeries; chapter: Chapter; initialPageIndex?: number };
  AddSeries: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function AppNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Library"
        screenOptions={{
          headerStyle: { backgroundColor: '#16161D' },
          headerTintColor: '#FFFFFF',
          contentStyle: { backgroundColor: '#0E0E12' },
        }}
      >
        <Stack.Screen name="Library" component={LibraryScreen} options={{ title: 'Kütüphane' }} />
        <Stack.Screen name="Detail" component={DetailScreen} options={{ title: 'Seri Detayı' }} />
        <Stack.Screen name="Reader" component={ReaderScreen} options={{ headerShown: false }} />
        <Stack.Screen
          name="AddSeries"
          component={AddSeriesScreen}
          options={{ title: 'Yeni Seri Ekle' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}