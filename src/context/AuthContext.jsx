// src/context/AuthContext.jsx
//
// Wraps the whole app. Keeps track of:
//   - currentUser: the Firebase Auth user object (or null if logged out)
//   - role: "clinic" or "admin", read from that user's Firestore doc
//   - loading: true while we're still checking auth state on page load
//
// Assumption (matches the usual pattern on the Android side): each user's
// Firestore document lives at  users/{uid}  — i.e. the document ID is the
// same as the Firebase Auth UID. If your Android app instead stores the
// UID as a *field* inside auto-ID documents, tell me and I'll adjust the
// lookup in fetchRole() below to a query instead of a direct doc() get.

import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [role, setRole] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);

      if (user) {
        try {
          // Force the auth token to be fully attached before anything
          // (like a real-time Firestore listener) tries to use it —
          // otherwise the very first request after login can race
          // ahead of the token and get a one-time, self-recovering
          // "permission denied" that's really just a timing issue.
          await user.getIdToken();

          const userDocRef = doc(db, 'users', user.uid);
          const userDocSnap = await getDoc(userDocRef);

          if (userDocSnap.exists()) {
            setRole(userDocSnap.data().role ?? null);
          } else {
            // Auth account exists but there's no matching Firestore profile.
            setRole(null);
          }
        } catch (err) {
          console.error('Failed to fetch user role:', err);
          setRole(null);
        }
      } else {
        setRole(null);
      }

      setLoading(false);
    });

    return unsubscribe;
  }, []);

  async function logout() {
    await signOut(auth);
  }

  const value = { currentUser, role, loading, logout };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
