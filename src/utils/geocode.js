// src/utils/geocode.js
//
// Converts a clinic's typed address into latitude/longitude using
// OpenStreetMap's Nominatim API — free, no key, no billing account.
// Policy: https://operations.osmfoundation.org/policies/nominatim/
//
// Two rules from that policy this file is built around:
//   1. Max 1 request/second, for the WHOLE app combined (not per
//      user). A human submitting one form can't hit that on their
//      own — the only place this actually matters is the one-time
//      backfill script in EnrollmentRequests.jsx, which deliberately
//      waits 1.1s between each request and runs one at a time.
//   2. A valid Referer or User-Agent identifying the app is required.
//      Browsers block JavaScript from setting a custom User-Agent (a
//      real security restriction — not something we can work around),
//      but browsers automatically send a Referer header with the
//      page's own URL, which satisfies the policy's "Referer OR
//      User-Agent" requirement with no extra code needed.
//
// Results get written permanently to Firestore once geocoded — that
// satisfies the policy's caching requirement, and we never re-geocode
// an address that already has coordinates unless it actually changed.

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';

export async function geocodeAddress(address) {
  if (!address) return null;

  const params = new URLSearchParams({
    q: address,
    format: 'jsonv2',
    limit: '1',
  });

  try {
    const response = await fetch(`${NOMINATIM_URL}?${params}`);
    if (!response.ok) {
      console.error('Nominatim request failed:', response.status);
      return null;
    }

    const results = await response.json();
    if (results.length === 0) {
      return null; // address couldn't be matched — not an error, just no result
    }

    return {
      clin_latitude: parseFloat(results[0].lat),
      clin_longitude: parseFloat(results[0].lon),
    };
  } catch (err) {
    console.error('Geocoding failed:', err);
    return null; // never block a save because geocoding failed
  }
}

// Small delay helper, used only by the backfill script to stay under
// Nominatim's 1 request/second limit.
export function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}