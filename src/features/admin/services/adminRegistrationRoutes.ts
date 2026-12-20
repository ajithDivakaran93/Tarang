export function adminRegistrationPath(editionId: string, eventId?: string | null): string {
  const path = '/admin/editions/' + encodeURIComponent(editionId) + '/registrations'
  return eventId ? path + '?event=' + encodeURIComponent(eventId) : path
}

/** Compatibility for existing bookmarks; never open an unscoped registration directory. */
export function legacyAdminRegistrationDestination(search: string): string {
  const params = new URLSearchParams(search)
  const editionId = params.get('edition')
  return editionId ? adminRegistrationPath(editionId, params.get('event')) : '/admin/editions'
}
