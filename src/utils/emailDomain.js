// Checks whether an email's domain (the part after @) can receive mail, using
// Google's public DNS lookup. Only the domain is sent, never the full address.
// Returns false only when the domain clearly doesn't exist or has no mail setup;
// if the lookup itself fails (offline, blocked), returns true so nobody is wrongly blocked.
async function lookup(domain, type) {
  const res = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=${type}`);
  if (!res.ok) throw new Error(`DNS lookup failed: ${res.status}`);
  return res.json();
}

export async function emailDomainExists(email) {
  const domain = email.split('@').pop()?.trim().toLowerCase();
  if (!domain) return false;
  try {
    const mx = await lookup(domain, 'MX');
    if (mx.Status === 3) return false; // NXDOMAIN: the domain doesn't exist
    if (mx.Status !== 0) return true; // unclear answer, don't block
    if (Array.isArray(mx.Answer) && mx.Answer.some((a) => a.type === 15)) return true;
    // No mail record: mail can still go to the domain's own address record
    const a = await lookup(domain, 'A');
    return Array.isArray(a.Answer) && a.Answer.length > 0;
  } catch (err) {
    console.error(err);
    return true;
  }
}
