// app/api/admin/signalements/route.ts
// GET /api/admin/signalements — liste des reservations dont le versement est gele (reserve a l'administrateur)
import { NextRequest, NextResponse } from 'next/server'
import { adminDb } from '@/lib/firebase-admin'
import { verifierAdmin } from '@/lib/admin'

export const dynamic = 'force-dynamic'

function enTexte(v: any): string | null {
  if (!v) return null
  if (typeof v.toDate === 'function') return v.toDate().toISOString()
  return String(v)
}

export async function GET(req: NextRequest) {
  const admin = await verifierAdmin(req)
  if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  try {
    const snap = await adminDb.collection('bookings').where('payoutStatus', '==', 'gele').get()
    const items: any[] = []

    for (const doc of snap.docs) {
      const b = doc.data()
      const hostDoc = await adminDb.collection('hosts').doc(b.hostId).get()
      const host = hostDoc.data()
      items.push({
        id:             doc.id,
        bookingCode:    b.bookingCode ?? null,
        date:           b.date ?? null,
        creneau:        b.creneau ?? null,
        totalAmount:    b.totalAmount ?? null,
        hostEarns:      b.hostEarns ?? null,
        customerEmail:  b.customerEmail ?? null,
        hostNom:        host ? `${host.prenom} ${host.nom}` : null,
        signalementAt:  enTexte(b.signalement?.at),
        clientAbsentAt: enTexte(b.clientAbsentAt),
        depositValidatedAt: enTexte(b.depositValidatedAt),
      })
    }

    return NextResponse.json({ items })
  } catch (err: any) {
    console.error('[admin/signalements]', err)
    return NextResponse.json({ error: err.message ?? 'Erreur serveur' }, { status: 500 })
  }
}