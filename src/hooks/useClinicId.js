// src/hooks/useClinicId.js
//
// A logged-in clinic user's users/{uid} doc has a clin_id field pointing
// at their real profile in the clinics collection (clinics/{clin_id}).
// This hook fetches that once and hands back the clin_id so pages don't
// each duplicate this lookup.

import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';

export function useClinicId() {
  const { currentUser } = useAuth();
  const [clinId, setClinId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const userSnap = await getDoc(doc(db, 'users', currentUser.uid));
        const id = userSnap.data()?.clin_id;

        if (!id) {
          setError('This account has no linked clinic profile. Contact your administrator.');
        } else {
          setClinId(id);
        }
      } catch (err) {
        console.error(err);
        setError('Could not load your clinic profile.');
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [currentUser.uid]);

  return { clinId, loading, error };
}
