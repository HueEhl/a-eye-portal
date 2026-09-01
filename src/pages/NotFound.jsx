// src/pages/NotFound.jsx
import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper-100 px-6 text-center">
      <div>
        <p className="font-display text-6xl text-ink-900">404</p>
        <p className="mt-3 font-sans text-sm text-slate-600">
          This page doesn't exist.
        </p>
        <Link to="/login" className="mt-6 inline-block font-sans text-sm font-semibold text-ink-900 underline">
          Back to login
        </Link>
      </div>
    </div>
  );
}
