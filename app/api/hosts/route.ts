// app/api/hosts/route.ts
// GET /api/hosts — Retourne tous les hôtes visibles (visible: true)
import { NextResponse } from 'next/server'
import { adminDb }      from '@/lib/firebase-admin'

export const dynamic    = 'force-dynamic'
export const revalidate = 0

export async function GET() {
  try {
    const snap = await adminDb
      .collection('hosts')
      .where('visible', '==', true)
      .get()

    const hosts = snap.docs.map(doc => {
      const data: Record<string, any> = { ...doc.data() }
      // Coordonnées privées : jamais exposées publiquement (visibles seulement après réservation)
      delete data.email
      delete data.telephone
      delete data.stripeAccountId
      return {
        id: doc.id,
        ...data,
        createdAt: data.createdAt?.toDate?.()?.toISOString() ?? null,
      }
    })

    const response = NextResponse.json({ hosts })
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate')
    return response
  } catch (err: any) {
    console.error('[hosts]', err.message)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}