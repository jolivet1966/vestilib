// lib/payout.ts
// Versement a l'hote : cree le transfert Stripe de sa part (hostEarns) une fois le depot valide,
// ou automatiquement 7 jours apres la date du depot (appel par le cron).
// Les fonds sont encaisses par VESTILIB : rien n'est verse tant que cette fonction n'a pas ete appelee.
import { adminDb } from '@/lib/firebase-admin'
import { stripe } from '@/lib/stripe'

export async function releaseHostPayout(bookingId: string): Promise<{ ok: boolean; reason?: string }> {
  const ref = adminDb.collection('bookings').doc(bookingId)
  const snap = await ref.get()
  if (!snap.exists) return { ok: false, reason: 'reservation introuvable' }
  const b = snap.data()!

  // Les anciennes reservations ont ete versees automatiquement par Stripe : on n'y touche pas
  if (!b.fondsRetenus) return { ok: false, reason: 'ancien circuit (deja verse par Stripe)' }
  // Un signalement gele le versement, mais le code de depot saisi par l'hote prouve que les deux
  // parties etaient presentes (le code n'est connu que du client) : le litige tombe et le versement est libere.
  const geleMaisCodeSaisi = b.payoutStatus === 'gele' && !!b.depositValidatedAt
  if (b.payoutStatus !== 'retenu' && !geleMaisCodeSaisi) return { ok: false, reason: `versement deja traite (${b.payoutStatus})` }
  if (b.status !== 'paid') return { ok: false, reason: 'paiement non encaisse' }

  // Identifiant du paiement encaisse (si absent, on le retrouve via le PaymentIntent)
  let chargeId: string | null = b.stripeChargeId ?? null
  if (!chargeId && b.stripePaymentIntentId) {
    const pi: any = await stripe.paymentIntents.retrieve(b.stripePaymentIntentId)
    chargeId = typeof pi.latest_charge === 'string' ? pi.latest_charge : (pi.latest_charge?.id ?? null)
  }
  if (!chargeId) return { ok: false, reason: 'paiement encaisse introuvable' }

  const hostDoc = await adminDb.collection('hosts').doc(b.hostId).get()
  const destination = hostDoc.data()?.stripeAccountId
  if (!destination) return { ok: false, reason: "compte Stripe de l'hote manquant" }

  const montant = Math.round((b.hostEarns ?? 0) * 100)
  if (montant <= 0) return { ok: false, reason: 'montant invalide' }

  // La cle d'idempotence empeche un double versement, meme si la fonction est appelee deux fois
  const transfer = await stripe.transfers.create(
    {
      amount:             montant,
      currency:           'eur',
      destination,
      source_transaction: chargeId,
      transfer_group:     bookingId,
      metadata:           { bookingId, bookingCode: b.bookingCode ?? '' },
    },
    { idempotencyKey: `payout_${bookingId}` }
  )

  await ref.update({
    payoutStatus:     'verse',
    stripeTransferId: transfer.id,
    stripeChargeId:   chargeId,
    payoutAt:         new Date(),
    ...(geleMaisCodeSaisi ? { signalementResoluPar: 'code_depot' } : {}),
  })
  return { ok: true }
}