/**
 * Did this request come from the machine itself or the house network, rather than the internet?
 * The recipe worker calls the app directly, so the caller Next.js reports (X-Forwarded-For: the
 * socket's address, or what the reverse proxy passed on for an outside visitor) is a loopback or
 * private address. A public address means the request came in through the proxy — not the worker.
 * This is an extra fence in front of the secret, not a replacement for it.
 */
export function isLocalCaller(forwardedFor: string | null | undefined): boolean {
  const first = (forwardedFor ?? "").split(",")[0].trim().toLowerCase();
  if (!first) return true; // no proxy and no address reported: a direct local call
  const ip = first.replace(/^\[|\]$/g, "").replace(/^::ffff:/, "");
  const v4 = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  // IPv6: loopback, unique local (fc00::/7), link local (fe80::/10)
  return ip === "::1" || /^f[cd][0-9a-f]{2}:/.test(ip) || /^fe[89ab][0-9a-f]:/.test(ip);
}
