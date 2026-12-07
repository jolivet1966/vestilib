// app/api/create-checkout/route.ts
// ─────────────────────────────────────────────────
// POST /api/create-checkout
//
// Crée une session Stripe Checkout avec split automatique :
//   70% → compte hôte (transfer_data.destination)
//   30% → VESTILIB    (application_fee_amount)
//
// Body attendu :
//   { hostId, amountEuros, description, customerEmail? }
// ─────────────────────────────────────────────────
import { NextRequest, NextResponse }  from 'next/server'
import { createCheckoutSession }      from '@/lib/stripe'
import { adminDb }                    from '@/lib/firebase-admin'
import { calculerTotalSecurise }      from '@/lib/tarifs'
import type { CreateCheckoutInput }   from '@/types'

export async function POST(req: NextRequest) {
  try {
    const body: CreateCheckoutInput = await req.json()
const { hostId, description, customerEmail, date, creneau, prestations } = body
    const { total: amountEuros } = calculerTotalSecurise(prestations ?? [])  
    if (!hostId || !amountEuros || !description) {
      return NextResponse.json(
        { error: 'Champs requis : hostId, amountEuros, description' },
        { status: 400 }
      )
    }
    if (amountEuros <= 0) {
      return NextResponse.json(
        { error: 'amountEuros doit être > 0' },
        { status: 400 }
      )
    }

    // Limite de réservation : 7 jours à l'avance maximum (une autorisation de carte n'est valable que 7 jours)
    // Tolérance d'un jour pour le décalage d'horloge (heure du serveur en UTC)
    const dateTexte = String(date ?? '')
    const dateResa = /^\d{4}-\d{2}-\d{2}$/.test(dateTexte) ? new Date(dateTexte + 'T00:00:00Z') : null
    const debutAujourdhui = new Date(); debutAujourdhui.setUTCHours(0, 0, 0, 0)
    const joursAvant = dateResa && !isNaN(dateResa.getTime())
      ? Math.round((dateResa.getTime() - debutAujourdhui.getTime()) / 86400000)
      : NaN
    if (isNaN(joursAvant) || joursAvant < -1) {
      return NextResponse.json({ error: 'Date de réservation invalide.' }, { status: 400 })
    }
    if (joursAvant > 8) {
      return NextResponse.json(
        { error: 'Vous pouvez réserver au maximum 7 jours avant la date souhaitée.' },
        { status: 400 }
      )
    }

    // 1. Récupérer l'hôte depuis Firestore
    const hostDoc = await adminDb.collection('hosts').doc(hostId).get()
    if (!hostDoc.exists) {
      return NextResponse.json({ error: 'Hôte introuvable' }, { status: 404 })
    }

    const host = hostDoc.data()!
    const hostPrivateDoc = await adminDb.collection('hosts').doc(hostId).collection('private').doc('contact').get()
    const hostPrivate = hostPrivateDoc.data() ?? {}
    if (!host.stripeAccountId) {
      return NextResponse.json(
        { error: "Cet hôte n'a pas encore de compte Stripe Connect" },
        { status: 400 }
      )
    }
    if (!host.stripePayoutsEnabled) {
      return NextResponse.json(
        { error: "L'onboarding Stripe de cet hôte n'est pas terminé" },
        { status: 400 }
      )
    }

    // Numéro de réservation réservé AVANT le paiement, pour que Stripe le connaisse
    const bookingRef = adminDb.collection('bookings').doc()

    // 2. Créer la session Checkout Stripe avec split 70/30
    const { sessionId, url } = await createCheckoutSession({
      hostStripeAccountId: host.stripeAccountId,
      amountEuros,
      description,
      customerEmail,
      metadata: {
        hostId,
        bookingId: bookingRef.id,
        hostEmail: hostPrivate.email,
        amountEuros: amountEuros.toString(),
      },
    })

    // 3. Créer une réservation "pending" dans Firestore
    await bookingRef.set({
      hostId,
      stripeCheckoutSessionId: sessionId,
      totalAmount:    amountEuros,
      hostEarns:      parseFloat((amountEuros * 0.7).toFixed(2)),
      vestilibCommission: parseFloat((amountEuros * 0.3).toFixed(2)),
      status:         'pending',
      fondsRetenus:   true,       // nouveau circuit : versement a l'hote apres validation du depot
      payoutStatus:   'retenu',
      customerEmail:  customerEmail ?? null,
      date:           date ?? null,
      creneau:        creneau ?? null,
      prestations:    prestations ?? null,
      createdAt:      new Date(),
      capturedAt:     null,
      cancelledAt:    null,
    })
    

    return NextResponse.json({
      success:   true,
      sessionId,
      url,                   // ← rediriger l'utilisateur vers cette URL
      bookingId: bookingRef.id,
    })

  } catch (err: any) {
    console.error('[create-checkout]', err)
    return NextResponse.json(
      { error: err.message ?? 'Erreur serveur' },
      { status: 500 }
    )
  }
}