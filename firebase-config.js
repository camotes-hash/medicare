// =========================================================================
// CareShield Medicare & Health - Firebase Configuration (firebase-config.js)
// Replace the placeholder values below with your own Firebase Web App config
// from Firebase Console -> Project Settings -> General -> Your apps.
// =========================================================================

export const firebaseConfig = {
  apiKey: "AIzaSyC9Evl5oKDWu1zQ5w0Xv5fOMYqzbqvzbIA",
  authDomain: "quixotic-art-230511.firebaseapp.com",
  databaseURL: "https://quixotic-art-230511.firebaseio.com",
  projectId: "quixotic-art-230511",
  storageBucket: "quixotic-art-230511.firebasestorage.app",
  messagingSenderId: "14669413631",
  appId: "1:14669413631:web:e94fe7a0bfdde7b8ade0ca"
};

export function isFirebaseConfigured() {
  return (
    firebaseConfig &&
    firebaseConfig.apiKey &&
    !firebaseConfig.apiKey.includes("AIzaSyC9Evl5oKDWu1zQ5w0Xv5fOMYqzbqvzbIA") &&
    !firebaseConfig.projectId.includes("quixotic-art-230511")
  );
}
