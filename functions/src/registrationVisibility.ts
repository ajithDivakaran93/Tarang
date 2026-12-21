import { FieldPath, type Query, type QueryDocumentSnapshot } from 'firebase-admin/firestore'

/** Keep the existing visible-row limit, but scan past expired historical records. */
export async function readVisibleRegistrationDocuments(query: Query, limit = 100): Promise<QueryDocumentSnapshot[]> {
  const base = query.orderBy(FieldPath.documentId())
  const visible: QueryDocumentSnapshot[] = []
  let pageQuery = base.limit(limit)
  while (visible.length < limit) {
    const page = await pageQuery.get()
    for (const doc of page.docs) {
      if (doc.data().status !== 'EXPIRED' && doc.data().paymentStatus !== 'EXPIRED') visible.push(doc)
      if (visible.length === limit) break
    }
    if (page.size < limit || visible.length === limit) break
    pageQuery = base.startAfter(page.docs[page.docs.length - 1]).limit(limit)
  }
  return visible
}
