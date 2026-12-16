/** Presentation only: never delete or alter stored expiry state. */
export function isVisibleRegistration(entry: { status: string }): boolean {
  return entry.status !== 'EXPIRED'
}
