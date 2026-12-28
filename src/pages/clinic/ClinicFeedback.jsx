import { useState } from 'react';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { btn, card } from '../../components/ui';

export default function ClinicFeedback() {
  const { currentUser } = useAuth();

  const [message, setMessage] = useState('');
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!rating) {
      setError('Please pick how many stars to give.');
      return;
    }
    if (!message.trim()) {
      setError('Please write a message before you send it.');
      return;
    }

    setSubmitting(true);
    try {
      await addDoc(collection(db, 'feedback'), {
        usr_id: currentUser.uid, // same field name the app and the feedback rule use
        appt_id: null,
        feed_type: 'app',
        feed_rating: rating,
        feed_message: message.trim(),
        feed_date: serverTimestamp(),
      });
      setMessage('');
      setRating(0);
      setSubmitted(true);
      setTimeout(() => setSubmitted(false), 2500);
    } catch (err) {
      console.error(err);
      setError('We couldn’t send your feedback. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className={card}>
      <h3 className="font-display text-lg text-ink-900">Send feedback</h3>
      <p className="mt-1 font-sans text-sm text-slate-600">
        Tell us what you think of this website: problems you found, ideas, or anything else.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-3">
        <div>
          <p id="rating-label" className="font-sans text-xs font-medium text-ink-900">Your rating</p>
          <div
            role="radiogroup"
            aria-labelledby="rating-label"
            className="mt-1 flex items-center gap-1"
            onMouseLeave={() => setHover(0)}
          >
            {[1, 2, 3, 4, 5].map((n) => {
              const filled = n <= (hover || rating);
              return (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={rating === n}
                  aria-label={`${n} star${n > 1 ? 's' : ''}`}
                  onClick={() => setRating(n)}
                  onMouseEnter={() => setHover(n)}
                  className={`text-3xl leading-none transition-colors ${
                    filled ? 'text-amber-500' : 'text-paper-300 hover:text-amber-300'
                  }`}
                >
                  ★
                </button>
              );
            })}
            {rating > 0 && (
              <span className="ml-2 font-sans text-sm text-slate-600">{rating} of 5</span>
            )}
          </div>
        </div>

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
          {submitted ? 'Sent — thank you!' : submitting ? 'Sending…' : 'Send feedback'}
        </button>
      </form>
    </section>
  );
}