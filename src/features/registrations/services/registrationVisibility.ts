/** Presentation only: never delete or alter stored expiry state. */
export function isVisibleRegistration(entry: { status: string; paymentStatus?: string }): boolean {
  return entry.status !== 'EXPIRED' && entry.paymentStatus !== 'EXPIRED'
}
