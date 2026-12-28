import { Link } from 'react-router-dom';
import { btn, card, empty, text } from '../components/ui';

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10 sm:px-6">
      <div className={`w-full max-w-md ${card}`}>
        <h1 className={text.pageTitle}>Page not found</h1>
        <div className={`mt-5 ${empty}`}>
          <p>We can't find this page. It may have moved, or the link may be wrong.</p>
          <Link to="/login" className={`${btn.secondary} mt-4`}>
            Go to log in
          </Link>
        </div>
      </div>
    </div>
  );
}
