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
          setError('This account isn’t linked to a clinic yet. Please contact A-Eye.');
        } else {
          setClinId(id);
        }
      } catch (err) {
        console.error(err);
        setError('We couldn’t load your clinic profile. Please refresh the page.');
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [currentUser.uid]);

  return { clinId, loading, error };
}
