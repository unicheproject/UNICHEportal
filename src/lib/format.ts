/**
 * Format an ISO timestamp as a European date (DD/MM/YYYY). Fixed to en-GB so the order does not
 * vary with the viewer's locale.
 */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB')
}
