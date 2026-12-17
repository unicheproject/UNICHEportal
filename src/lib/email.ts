/**
 * Loose email shape check for inline form feedback: something@something.tld, no spaces. The
 * Catalogue does the authoritative validation; this only catches obvious typos before a request.
 */
export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}
