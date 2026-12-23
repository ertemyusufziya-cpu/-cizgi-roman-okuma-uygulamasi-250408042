import {
  Timestamp,
  Unsubscribe,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Chapter, MangaSeries } from '../types/manga';
import { db } from './firebase';

export interface CommentItem {
  id: string;
  userId: string;
  username: string;
  text: string;
  isSpoiler: boolean;
  createdAt: Timestamp | null;
}

export interface AdminCommentItem extends CommentItem {
  seriesId: string;
  seriesTitle: string;
  chapterId?: string;
  chapterTitle?: string;
}

export interface AdminUserItem {
  uid: string;
  username: string;
  email: string;
  bio: string;
  role: 'user' | 'admin';
}

export interface RatingSummary {
  average: number;
  count: number;
  userRating: number | null;
}

function getCommentsCollectionRef(seriesId: string, chapterId?: string) {
  return chapterId
    ? collection(db, 'series', seriesId, 'chapters', chapterId, 'comments')
    : collection(db, 'series', seriesId, 'comments');
}

function getCommentDocRef(
  seriesId: string,
  commentId: string,
  chapterId?: string,
) {
  return chapterId
    ? doc(db, 'series', seriesId, 'chapters', chapterId, 'comments', commentId)
    : doc(db, 'series', seriesId, 'comments', commentId);
}

export async function fetchAllSeriesFromCloud(): Promise<MangaSeries[]> {
  const seriesSnap = await getDocs(
    query(collection(db, 'series'), orderBy('createdAt', 'desc')),
  );

  const results: MangaSeries[] = [];

  for (const sDoc of seriesSnap.docs) {
    const data = sDoc.data();
    const chSnap = await getDocs(
      query(
        collection(db, 'series', sDoc.id, 'chapters'),
        orderBy('number', 'asc'),
      ),
    );

    const chapters: Chapter[] = chSnap.docs.map(cDoc => {
      const c = cDoc.data();
      return {
        id: cDoc.id,
        number: Number(c.number) || 1,
        title: String(c.title || `${c.number}. Bölüm`),
        pages: Array.isArray(c.pages) ? c.pages : [],
      };
    });

    results.push({
      id: sDoc.id,
      title: String(data.title || 'İsimsiz Seri'),
      author: String(data.author || 'Bilinmeyen Yazar'),
      type: data.type === 'Çizgi Roman' ? 'Çizgi Roman' : 'Manga',
      direction: data.direction === 'ltr' ? 'ltr' : 'rtl',
      coverUrl: String(data.coverUrl || 'https://picsum.photos/400/560'),
      synopsis: String(data.synopsis || ''),
      chapters,
    });
  }

  return results;
}

export async function saveSeriesToCloud(
  series: Omit<MangaSeries, 'id' | 'chapters'>,
): Promise<string> {
  const ref = await addDoc(collection(db, 'series'), {
    ...series,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateSeriesInCloud(
  seriesId: string,
  patch: Partial<
    Pick<
      MangaSeries,
      'title' | 'author' | 'type' | 'direction' | 'coverUrl' | 'synopsis'
    >
  >,
): Promise<void> {
  await updateDoc(doc(db, 'series', seriesId), {
    ...patch,
    updatedAt: serverTimestamp(),
  });
}

export async function saveChapterToCloud(
  seriesId: string,
  chapter: Omit<Chapter, 'id'>,
): Promise<string> {
  const ref = await addDoc(collection(db, 'series', seriesId, 'chapters'), {
    number: chapter.number,
    title: chapter.title,
    pages: chapter.pages,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export function subscribeToComments(
  seriesId: string,
  chapterId: string | undefined,
  onChange: (comments: CommentItem[]) => void,
  onError?: () => void,
): Unsubscribe {
  const colRef = getCommentsCollectionRef(seriesId, chapterId);
  const q = query(colRef, orderBy('createdAt', 'desc'));

  return onSnapshot(
    q,
    snap => {
      const list: CommentItem[] = snap.docs.map(d => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId || ''),
          username: String(data.username || 'Anonim'),
          text: String(data.text || ''),
          isSpoiler: Boolean(data.isSpoiler),
          createdAt: data.createdAt ?? null,
        };
      });
      onChange(list);
    },
    () => onError?.(),
  );
}

export async function addCommentToCloud(params: {
  seriesId: string;
  chapterId?: string;
  userId: string;
  username: string;
  text: string;
  isSpoiler: boolean;
}): Promise<string> {
  const colRef = getCommentsCollectionRef(params.seriesId, params.chapterId);
  const ref = await addDoc(colRef, {
    userId: params.userId,
    username: params.username,
    text: params.text,
    isSpoiler: params.isSpoiler,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function deleteCommentFromCloud(params: {
  seriesId: string;
  chapterId?: string;
  commentId: string;
}): Promise<void> {
  await deleteDoc(
    getCommentDocRef(params.seriesId, params.commentId, params.chapterId),
  );
}

export async function setSeriesRating(params: {
  seriesId: string;
  userId: string;
  rating: number;
}): Promise<void> {
  const clamped = Math.min(10, Math.max(1, Math.round(params.rating)));
  await setDoc(
    doc(db, 'series', params.seriesId, 'ratings', params.userId),
    {
      userId: params.userId,
      rating: clamped,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

export async function getSeriesRatingSummary(
  seriesId: string,
  currentUserId?: string,
): Promise<RatingSummary> {
  const snap = await getDocs(collection(db, 'series', seriesId, 'ratings'));
  if (snap.empty) {
    return { average: 0, count: 0, userRating: null };
  }

  let total = 0;
  let userRating: number | null = null;

  for (const rDoc of snap.docs) {
    const val = Number(rDoc.data().rating) || 0;
    total += val;
    if (currentUserId && rDoc.id === currentUserId) {
      userRating = val;
    }
  }

  return {
    average: Number((total / snap.docs.length).toFixed(1)),
    count: snap.docs.length,
    userRating,
  };
}

export async function upsertUserProfile(params: {
  uid: string;
  username: string;
  email: string;
  bio?: string;
  role?: 'user' | 'admin';
}): Promise<void> {
  const ref = doc(db, 'users', params.uid);
  const existing = await getDoc(ref);
  await setDoc(
    ref,
    {
      username: params.username,
      email: params.email,
      bio: params.bio ?? '',
      role: existing.exists() ? existing.data().role : params.role ?? 'user',
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

export async function fetchAllUsersFromCloud(): Promise<AdminUserItem[]> {
  const snap = await getDocs(collection(db, 'users'));
  const list: AdminUserItem[] = snap.docs.map(d => {
    const data = d.data();
    return {
      uid: d.id,
      username: String(data.username || 'Kullanıcı'),
      email: String(data.email || ''),
      bio: String(data.bio || ''),
      role: data.role === 'admin' ? 'admin' : 'user',
    };
  });

  list.sort((a, b) => {
    if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
    return a.username.localeCompare(b.username, 'tr');
  });

  return list;
}

export async function updateUserRoleInCloud(
  uid: string,
  role: 'user' | 'admin',
): Promise<void> {
  await updateDoc(doc(db, 'users', uid), {
    role,
    updatedAt: serverTimestamp(),
  });
}

export async function fetchAllCommentsForAdmin(): Promise<AdminCommentItem[]> {
  const seriesSnap = await getDocs(collection(db, 'series'));
  const allComments: AdminCommentItem[] = [];

  for (const sDoc of seriesSnap.docs) {
    const seriesTitle = String(sDoc.data().title || 'İsimsiz Seri');

    const seriesCommentsSnap = await getDocs(
      collection(db, 'series', sDoc.id, 'comments'),
    );
    for (const cDoc of seriesCommentsSnap.docs) {
      const data = cDoc.data();
      allComments.push({
        id: cDoc.id,
        seriesId: sDoc.id,
        seriesTitle,
        userId: String(data.userId || ''),
        username: String(data.username || 'Anonim'),
        text: String(data.text || ''),
        isSpoiler: Boolean(data.isSpoiler),
        createdAt: data.createdAt ?? null,
      });
    }

    const chaptersSnap = await getDocs(
      collection(db, 'series', sDoc.id, 'chapters'),
    );
    for (const chDoc of chaptersSnap.docs) {
      const chapterTitle = String(
        chDoc.data().title || `${chDoc.data().number || 1}. Bölüm`,
      );
      const chCommentsSnap = await getDocs(
        collection(db, 'series', sDoc.id, 'chapters', chDoc.id, 'comments'),
      );
      for (const cDoc of chCommentsSnap.docs) {
        const data = cDoc.data();
        allComments.push({
          id: cDoc.id,
          seriesId: sDoc.id,
          seriesTitle,
          chapterId: chDoc.id,
          chapterTitle,
          userId: String(data.userId || ''),
          username: String(data.username || 'Anonim'),
          text: String(data.text || ''),
          isSpoiler: Boolean(data.isSpoiler),
          createdAt: data.createdAt ?? null,
        });
      }
    }
  }

  allComments.sort((a, b) => {
    const ta = a.createdAt?.toMillis?.() ?? 0;
    const tb = b.createdAt?.toMillis?.() ?? 0;
    return tb - ta;
  });

  return allComments;
}

export async function deleteSeriesCascadeFromCloud(
  seriesId: string,
): Promise<void> {
  const chaptersSnap = await getDocs(
    collection(db, 'series', seriesId, 'chapters'),
  );
  for (const chDoc of chaptersSnap.docs) {
    const chComments = await getDocs(
      collection(db, 'series', seriesId, 'chapters', chDoc.id, 'comments'),
    );
    for (const cDoc of chComments.docs) {
      await deleteDoc(cDoc.ref);
    }
    await deleteDoc(chDoc.ref);
  }

  const seriesComments = await getDocs(
    collection(db, 'series', seriesId, 'comments'),
  );
  for (const cDoc of seriesComments.docs) {
    await deleteDoc(cDoc.ref);
  }

  const ratingsSnap = await getDocs(
    collection(db, 'series', seriesId, 'ratings'),
  );
  for (const rDoc of ratingsSnap.docs) {
    await deleteDoc(rDoc.ref);
  }

  await deleteDoc(doc(db, 'series', seriesId));
}

export async function deleteSeriesFromCloud(seriesId: string): Promise<void> {
  await deleteSeriesCascadeFromCloud(seriesId);
}

export async function searchSeriesByType(type: 'Manga' | 'Çizgi Roman') {
  const snap = await getDocs(
    query(collection(db, 'series'), where('type', '==', type)),
  );
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
