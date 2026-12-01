import { useState } from 'react';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { btn, card } from '../../components/ui';

export default function ClinicFeedback() {
  const { currentUser } = useAuth();

  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!message.trim()) {
      setError('Please enter a message before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'feedback'), {
        usr_id: currentUser.uid, // same field name the app and the feedback rule use
        appt_id: null,
        feed_type: 'app',
        feed_rating: null,
        feed_message: message.trim(),
        feed_date: serverTimestamp(),
      });
      setMessage('');
      setSubmitted(true);
      setTimeout(() => setSubmitted(false), 2500);
    } catch (err) {
      console.error(err);
      setError('Could not submit your feedback. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className={card}>
      <h3 className="font-display text-lg text-ink-900">Send feedback</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        Tell us about your experience with the clinic portal — bugs, suggestions, anything.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-3">
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={4}
          placeholder="What's on your mind?"
          className="w-full rounded-lg border border-paper-300 bg-white px-3.5 py-2.5 font-sans text-sm text-ink-900 outline-none focus:border-ink-500 focus:ring-2 focus:ring-ink-500/20"
        />

        {error && (
          <p role="alert" className="font-sans text-sm text-rust-600">{error}</p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className={btn.primary}
        >
          {submitted ? 'Sent — thank you!' : submitting ? 'Sending…' : 'Submit feedback'}
        </button>
      </form>
    </section>
  );
}