import { getApp, getApps, initializeApp } from 'firebase/app';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FirebaseAuth from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyBPjONaxIf9X0Y2MQ_grCGdqz00NXKFzpE',
  authDomain: 'mangacomicreader-93e7b.firebaseapp.com',
  projectId: 'mangacomicreader-93e7b',
  storageBucket: 'mangacomicreader-93e7b.firebasestorage.app',
  messagingSenderId: '236080369650',
  appId: '1:236080369650:web:9ac8de271bc4a3aaa5656b',
  measurementId: 'G-GVBZGB87VR',
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

const getReactNativePersistence = (
  FirebaseAuth as unknown as {
    getReactNativePersistence?: (
      storage: typeof AsyncStorage,
    ) => FirebaseAuth.Persistence;
  }
).getReactNativePersistence;

function createAuth(): FirebaseAuth.Auth {
  if (typeof getReactNativePersistence !== 'function') {
    return FirebaseAuth.getAuth(app);
  }

  try {
    return FirebaseAuth.initializeAuth(app, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  } catch {
    return FirebaseAuth.getAuth(app);
  }
}

export const auth: FirebaseAuth.Auth = createAuth();
export const db = getFirestore(app);


