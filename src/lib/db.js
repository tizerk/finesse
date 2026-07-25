import { openDB } from 'idb';

const DB_NAME = 'finesse-trainer-db';
const DB_VERSION = 1;

let dbPromise = null;

export function getDB() {
  if (typeof window === 'undefined') return null;
  
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('user_profile')) {
          db.createObjectStore('user_profile', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('mechanic_mastery')) {
          db.createObjectStore('mechanic_mastery', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('placement_stats')) {
          db.createObjectStore('placement_stats', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function getProfile() {
  const db = await getDB();
  if (!db) return null;
  let profile = await db.get('user_profile', 'default');
  if (!profile) {
    profile = { id: 'default', baselineCompleted: false, overallSpeed: 0 };
    await db.put('user_profile', profile);
  }
  return profile;
}

export async function updateProfile(data) {
  const db = await getDB();
  if (!db) return;
  const profile = await getProfile();
  await db.put('user_profile', { ...profile, ...data });
}

export async function getAllPlacementStats() {
  const db = await getDB();
  if (!db) return [];
  return db.getAll('placement_stats');
}

export async function saveDrillResults(results, isBaseline = false) {
  const db = await getDB();
  if (!db) return;
  
  const tx = db.transaction(['mechanic_mastery', 'placement_stats', 'user_profile'], 'readwrite');
  
  for (const res of results) {
    // res: { mechanicId, pieceId, fault: boolean, time: number }
    const mechStore = tx.objectStore('mechanic_mastery');
    let mech = await mechStore.get(res.mechanicId) || { id: res.mechanicId, attempts: 0, faults: 0, totalTime: 0, confidence: 0 };
    mech.attempts++;
    if (res.fault) mech.faults++;
    mech.totalTime += res.time;
    // Simple confidence metric for now (1.0 = perfect, 0.0 = terrible)
    const accuracy = 1 - (mech.faults / mech.attempts);
    mech.confidence = accuracy; 
    await mechStore.put(mech);

    const placeStore = tx.objectStore('placement_stats');
    let place = await placeStore.get(res.pieceId) || { id: res.pieceId, attempts: 0, faults: 0, totalTime: 0 };
    place.attempts++;
    if (res.fault) place.faults++;
    place.totalTime += res.time;
    await placeStore.put(place);
  }

  if (isBaseline) {
    const profileStore = tx.objectStore('user_profile');
    let profile = await profileStore.get('default') || { id: 'default' };
    profile.baselineCompleted = true;
    await profileStore.put(profile);
  }
  
  await tx.done;
}

export async function clearProgress() {
  const db = await getDB();
  if (!db) return;
  const tx = db.transaction(['mechanic_mastery', 'placement_stats', 'user_profile'], 'readwrite');
  await tx.objectStore('mechanic_mastery').clear();
  await tx.objectStore('placement_stats').clear();
  let profile = await tx.objectStore('user_profile').get('default') || { id: 'default' };
  profile.baselineCompleted = false;
  await tx.objectStore('user_profile').put(profile);
  await tx.done;
}
