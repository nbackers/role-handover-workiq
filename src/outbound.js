/**
 * Outbound allow-list guard.
 *
 * Anything that emails or posts (the manager's Teams card, the successor's email, the pack link)
 * passes every recipient through this guard first. Only addresses on an allowed domain pass;
 * by default that is exactly contoso.com. Subdomains and look-alikes do not pass
 * ("contoso.com.example", "contoso-mail.com", "fabrikam.example").
 *
 * The rule is fail closed: if any recipient in To, Cc or Bcc is blocked, the whole message is
 * blocked. Removing the bad address and sending to the rest is a decision for a person.
 */

export const DEFAULT_ALLOWED_DOMAINS = Object.freeze(['contoso.com']);

const ADDRESS = /^[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)$/;

/** Accepts "Name <a@b>" or "a@b". Returns a lower-cased address, or null if malformed. */
export function normaliseAddress(value) {
  if (typeof value !== 'string') return null;
  let v = value.trim();
  const angled = v.match(/<([^<>]+)>\s*$/);
  if (angled) v = angled[1].trim();
  if (/\s/.test(v) || (v.match(/@/g) ?? []).length !== 1) return null;
  if (!ADDRESS.test(v)) return null;
  return v.toLowerCase();
}

/**
 * @param {string[]} recipients
 * @param {{ allowedDomains?: string[] }} [options]
 * @returns {{ ok: boolean, allowed: string[], blocked: Array<{ address: string, reason: string }> }}
 */
export function checkRecipients(recipients, { allowedDomains = DEFAULT_ALLOWED_DOMAINS } = {}) {
  const allow = allowedDomains.map((d) => d.toLowerCase());
  const allowed = [];
  const blocked = [];
  for (const raw of recipients ?? []) {
    const address = normaliseAddress(raw);
    if (!address) {
      blocked.push({ address: String(raw), reason: 'malformed' });
      continue;
    }
    const domain = address.split('@')[1];
    if (allow.includes(domain)) allowed.push(address);
    else blocked.push({ address, reason: 'domain_not_allowed' });
  }
  return { ok: blocked.length === 0 && allowed.length > 0, allowed: [...new Set(allowed)], blocked };
}

/**
 * Check a whole message: to, cc and bcc together.
 * @param {{ to?: string[], cc?: string[], bcc?: string[] }} message
 */
export function guardOutbound(message, options = {}) {
  const all = [...(message?.to ?? []), ...(message?.cc ?? []), ...(message?.bcc ?? [])];
  const result = checkRecipients(all, options);
  if (!(message?.to ?? []).length) return { ...result, ok: false, reason: 'no_recipient' };
  return { ...result, reason: result.ok ? null : 'recipient_blocked' };
}
