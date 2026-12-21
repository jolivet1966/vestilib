// app/api/admin/resolve-signalement/route.ts
// POST /api/admin/resolve-signalement — arbitrage d'un signalement (reserve a l'administrateur)
//  - action "rembourser" : remboursement integral du client dans Stripe
//  - action "verser"     : liberation du versement a l'hote
import { NextRequest, NextResponse } from 'next/server'
import { adminDb } from '@/lib/firebase-admin'
import { stripe } from '@/lib/stripe'
import { releaseHostPayout } from '@/lib/payout'
import { verifierAdmin } from '@/lib/admin'

export async function POST(req: NextRequest) {
  const admin = await verifierAdmin(req)
  if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  try {
    const { bookingId, action } = await req.json()
    if (!bookingId || (action !== 'rembourser' && action !== 'verser')) {
      return NextResponse.json({ error: 'bookingId et action requis' }, { status: 400 })
    }

    const ref = adminDb.collection('bookings').doc(bookingId)
    const snap = await ref.get()
    if (!snap.exists) return NextResponse.json({ error: 'Reservation introuvable' }, { status: 404 })
    const b = snap.data()!

    if (b.status !== 'paid' || !b.fondsRetenus || b.payoutStatus !== 'gele') {
      return NextResponse.json({ error: "Cette reservation n'est plus en attente d'arbitrage." }, { status: 409 })
    }

    // ── Remboursement du client ──
    if (action === 'rembourser') {
      let chargeId: string | null = b.stripeChargeId ?? null
      if (!chargeId && b.stripePaymentIntentId) {
        const pi: any = await stripe.paymentIntents.retrieve(b.stripePaymentIntentId)
        chargeId = typeof pi.latest_charge === 'string' ? pi.latest_charge : (pi.latest_charge?.id ?? null)
      }
      if (!chargeId) return NextResponse.json({ error: 'Paiement encaisse introuvable.' }, { status: 409 })

      // La cle d'idempotence empeche un double remboursement
      await stripe.refunds.create(
        { charge: chargeId, metadata: { bookingId, bookingCode: b.bookingCode ?? '' } },
        { idempotencyKey: `refund_${bookingId}` }
      )
      await ref.update({
        payoutStatus:          'rembourse',
        refundedAt:            new Date(),
        signalementResoluPar:  'admin_rembourse',
      })
      return NextResponse.json({ success: true })
    }

    // ── Versement a l'hote ──
    await ref.update({ payoutStatus: 'retenu' })
    const res = await releaseHostPayout(bookingId)
    if (!res.ok) {
      await ref.update({ payoutStatus: 'gele' })
      return NextResponse.json({ error: `Versement impossible : ${res.reason}` }, { status: 409 })
    }
    await ref.update({ signalementResoluPar: 'admin_verse' })
    return NextResponse.json({ success: true })

  } catch (err: any) {
    console.error('[admin/resolve-signalement]', err)
    return NextResponse.json({ error: err.message ?? 'Erreur serveur' }, { status: 500 })
  }
}