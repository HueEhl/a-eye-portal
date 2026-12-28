import { useState } from 'react';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { banner, btn, card, input, label, text, tile } from '../../components/ui';
import PageTitle from '../../components/PageTitle';
import { useToast } from '../../components/toastContext';

const RATING_WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

export default function ClinicFeedback() {
  const { currentUser } = useAuth();

  const [message, setMessage] = useState('');
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const showToast = useToast();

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
      showToast('Feedback sent. Thank you!');
      setTimeout(() => setSubmitted(false), 2500);
    } catch (err) {
      console.error(err);
      setError('We couldn’t send your feedback. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const shown = hover || rating;

  return (
    <div>
      <PageTitle
        title="Send feedback"
        description="Tell us what you think of this website: problems you found, ideas, or anything else."
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className={tile.lilac}>
          <p id="rating-label" className={`text-lilac-text ${text.tileTitle}`}>How would you rate this website?</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <div role="radiogroup" aria-labelledby="rating-label" className="flex items-center" onMouseLeave={() => setHover(0)}>
              {[1, 2, 3, 4, 5].map((n) => {
                const filled = n <= shown;
                return (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={rating === n}
                    aria-label={`${n} star${n > 1 ? 's' : ''}, ${RATING_WORDS[n]}`}
                    onClick={() => setRating(n)}
                    onMouseEnter={() => setHover(n)}
                    className={`flex size-11 items-center justify-center rounded-full text-[2rem] leading-none transition-colors focus:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/45 ${
                      filled ? 'text-star' : 'text-lilac/40 hover:text-star/60'
                    }`}
                  >
                    <span key={rating === n ? `on-${rating}` : 'off'} className={rating === n ? 'aeye-badge-pop inline-block' : 'inline-block'}>
                      ★
                    </span>
                  </button>
                );
              })}
            </div>
            <span className="min-w-24 font-sans text-base font-semibold text-lilac-text" aria-live="polite">
              {shown > 0 ? RATING_WORDS[shown] : 'Pick 1 to 5 stars'}
            </span>
          </div>
        </div>

        <section className={card}>
          <label htmlFor="feedbackMessage" className={label}>Your message</label>
          <textarea
            id="feedbackMessage"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={5}
            placeholder="What's on your mind?"
            className={input}
          />

          {error && (
            <p role="alert" className={`mt-4 ${banner.error}`}>{error}</p>
          )}

          <button type="submit" disabled={submitting} className={`${btn.primary} mt-5`}>
            {submitted ? 'Sent, thank you!' : submitting ? 'Sending…' : 'Send feedback'}
          </button>
        </section>
      </form>
    </div>
  );
}
