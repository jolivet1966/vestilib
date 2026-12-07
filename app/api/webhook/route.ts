// app/api/webhook/route.ts
import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { randomInt } from 'crypto'

export const dynamic = 'force-dynamic'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://vestilib-z8oc.vercel.app'

import { sendPush } from '@/lib/push'

export async function POST(req: NextRequest) {
  const payload   = Buffer.from(await req.arrayBuffer())
  const signature = req.headers.get('stripe-signature') ?? ''

  let event: Stripe.Event

  try {
    const { stripe } = await import('@/lib/stripe')
    const secret = process.env.STRIPE_WEBHOOK_SECRET!
    const secretConnect = process.env.STRIPE_WEBHOOK_SECRET_CONNECT
    try {
      event = stripe.webhooks.constructEvent(payload, signature, secret)
    } catch {
      if (!secretConnect) {
        console.error('[webhook] STRIPE_WEBHOOK_SECRET_CONNECT manquant')
        return NextResponse.json({ error: 'Config manquante' }, { status: 400 })
      }
      event = stripe.webhooks.constructEvent(payload, signature, secretConnect)
    }
  } catch (err: any) {
    console.error('[webhook] Signature invalide:', err.message)
    return NextResponse.json({ error: 'Signature invalide' }, { status: 400 })
  }

  try {
    const { adminDb } = await import('@/lib/firebase-admin')

    switch (event.type) {

      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session
        const bookingCode = 'VST-' + Math.floor(Math.random() * 9000 + 1000)

        const snap = await adminDb
          .collection('bookings')
          .where('stripeCheckoutSessionId', '==', session.id)
          .limit(1)
          .get()

        if (!snap.empty) {
          const bookingDoc  = snap.docs[0]
          const bookingData = bookingDoc.data()

          if (bookingData.status === 'paid' || bookingData.status === 'authorized') {
            console.log(`[webhook] checkout.session.completed deja traite pour booking ${bookingDoc.id}, ignore`)
            break
          }

          // Si la prestation a lieu dans moins de 48h, la reservation est ferme :
          // on capture immediatement au lieu d'attendre le cron horaire
          const datePrestation = bookingData.date ? new Date(bookingData.date + 'T00:00:00') : null
          const dans48h = new Date(Date.now() + 48 * 60 * 60 * 1000)
          const captureImmediate = !!(datePrestation && datePrestation <= dans48h && session.payment_intent)

          let hostPrivateForEmail: any = {}
          if (captureImmediate) {
            try {
              const { stripe } = await import('@/lib/stripe')
              const piCapture: any = await stripe.paymentIntents.capture(session.payment_intent as string)
              const chargeId: string | null =
                typeof piCapture.latest_charge === 'string' ? piCapture.latest_charge : (piCapture.latest_charge?.id ?? null)

              const hostPrivateDoc = await adminDb.collection('hosts').doc(bookingData.hostId).collection('private').doc('contact').get()
              hostPrivateForEmail = hostPrivateDoc.data() ?? {}

              await bookingDoc.ref.update({
                status:                'paid',
                bookingCode,
                authorizedAt:          new Date(),
                capturedAt:            new Date(),
                stripePaymentIntentId: session.payment_intent ?? null,
                stripeChargeId:        chargeId,
                hostEmail:             hostPrivateForEmail.email ?? null,
                hostTelephone:         hostPrivateForEmail.telephone ?? null,
                vuHote:                false,
              })
              console.log(`[webhook] Reservation a moins de 48h, capture immediate : ${bookingDoc.id} (${bookingCode})`)
            } catch (captureErr: any) {
              console.error('[webhook] Echec capture immediate, fallback authorized:', captureErr.message)
              await bookingDoc.ref.update({
                status:                'authorized',
                bookingCode,
                authorizedAt:          new Date(),
                stripePaymentIntentId: session.payment_intent ?? null,
              })
            }
          } else {
            await bookingDoc.ref.update({
              status:                'authorized',
              bookingCode,
              authorizedAt:          new Date(),
              stripePaymentIntentId: session.payment_intent ?? null,
            })
          }

          console.log(`[webhook] Booking paye : ${bookingDoc.id} (${bookingCode})`)

          // Code de depot : secret du client, jamais lisible par l'hote (collection fermee par les regles)
          try {
            const codeRef = adminDb.collection('depositCodes').doc(bookingDoc.id)
            if (!(await codeRef.get()).exists) {
              await codeRef.set({
                code:          String(randomInt(0, 1000000)).padStart(6, '0'),
                customerEmail: bookingData.customerEmail ?? null,
                hostId:        bookingData.hostId,
                attempts:      0,
                createdAt:     new Date(),
              })
            }
          } catch (codeErr: any) {
            console.error('[webhook] Erreur creation code de depot:', codeErr.message)
          }

          const hostDoc = await adminDb.collection('hosts').doc(bookingData.hostId).get()
          const host    = hostDoc.data()
          const hostPrivateDoc = await adminDb.collection('hosts').doc(bookingData.hostId).collection('private').doc('contact').get()
          const hostPrivate = hostPrivateDoc.data() ?? {}

          try {
            const { sendConfirmationUser, sendNotificationHote } = await import('@/lib/emails')

            if (bookingData.customerEmail && host) {
              await sendConfirmationUser({
                to:          bookingData.customerEmail,
                bookingCode,
                totalAmount: bookingData.totalAmount,
                hostNom:     `${host.prenom} ${host.nom}`,
                hostAdresse: host.adresse ?? '',
                hostVille:   host.ville ?? '',
                date:        bookingData.date ?? null,
                creneau:     bookingData.creneau ?? null,
              })
              console.log(`[webhook] Email utilisateur envoye a ${bookingData.customerEmail}`)
            }

            if (hostPrivate.email) {
              await sendNotificationHote({
                to:            hostPrivate.email,
                hostPrenom:    host?.prenom ?? '',
                bookingCode,
                totalAmount:   bookingData.totalAmount?.toString() ?? '0',
                hostEarns:     bookingData.hostEarns?.toString() ?? '0',
                customerEmail: bookingData.customerEmail ?? null,
                date:          bookingData.date ?? null,
                creneau:       bookingData.creneau ?? null,
              })
              console.log(`[webhook] Email hote envoye a ${hostPrivate.email}`)
            }
          } catch (emailErr: any) {
            console.error('[webhook] Erreur envoi email:', emailErr.message)
          }

          if (bookingData.customerEmail) {
            await sendPush({
              userEmail: bookingData.customerEmail,
              title: 'Reservation confirmee',
              body:  `Votre reservation ${bookingCode} est confirmee !`,
              url:   `${APP_URL}/profil`,
            })
          }
          if (hostPrivate.email) {
            await sendPush({
              userEmail: hostPrivate.email,
              title: 'Nouvelle reservation',
              body:  `Vous avez recu une nouvelle reservation (${bookingCode}).`,
              url:   `${APP_URL}/host/dashboard`,
            })
          }

        } else {
          console.warn(`[webhook] Aucune booking trouvee pour session ${session.id}`)
        }
        break
      }

      case 'checkout.session.expired': {
        const session = event.data.object as Stripe.Checkout.Session

        const snap = await adminDb
          .collection('bookings')
          .where('stripeCheckoutSessionId', '==', session.id)
          .limit(1)
          .get()

        if (!snap.empty) {
          const bookingData = snap.docs[0].data()
          await snap.docs[0].ref.update({
            status:    'expired',
            expiredAt: new Date(),
          })
          console.log(`[webhook] Session expiree : booking ${snap.docs[0].id}`)

          if (bookingData.customerEmail) {
            await sendPush({
              userEmail: bookingData.customerEmail,
              title: 'Session expiree',
              body:  'Votre session de paiement a expire. Vous pouvez reessayer.',
              url:   `${APP_URL}/map`,
            })
          }
        } else {
          console.warn(`[webhook] Aucune booking trouvee pour session expiree ${session.id}`)
        }
        break
      }

      case 'payment_intent.payment_failed': {
        const pi = event.data.object as Stripe.PaymentIntent

        // La reservation est retrouvee par son numero exact (jamais "la premiere de l'hote")
        let bookingSnap: any = null

        const snap = await adminDb
          .collection('bookings')
          .where('stripePaymentIntentId', '==', pi.id)
          .limit(1)
          .get()

        if (!snap.empty) {
          bookingSnap = snap.docs[0]
        } else if (pi.metadata?.bookingId) {
          const byId = await adminDb.collection('bookings').doc(pi.metadata.bookingId).get()
          if (byId.exists) bookingSnap = byId
        }

        if (!bookingSnap) {
          console.warn(`[webhook] Paiement echoue sans reservation identifiable : ${pi.id}`)
        } else if (bookingSnap.data().status === 'paid' || bookingSnap.data().status === 'authorized') {
          console.log(`[webhook] Paiement echoue ignore, reservation deja ${bookingSnap.data().status} : ${bookingSnap.id}`)
        } else {
          await bookingSnap.ref.update({
            status:                'failed',
            failedAt:              new Date(),
            stripePaymentIntentId: pi.id,
            failureMessage:        pi.last_payment_error?.message ?? null,
          })
          console.log(`[webhook] Paiement echoue : booking ${bookingSnap.id}`)
        }
        break
      }

      
      case 'payout.paid': {
        const payout = event.data.object as Stripe.Payout
        if (!event.account) {
          console.warn(`[webhook] payout.paid sans event.account, ignore : ${payout.id}`)
          break
        }

        await adminDb.collection('payouts').add({
          stripeAccountId: event.account,
          payoutId:        payout.id,
          amount:          payout.amount / 100,
          arrivalDate:     new Date(payout.arrival_date * 1000),
          status:          'paid',
          createdAt:       new Date(),
        })
        console.log(`[webhook] Virement enregistre : ${payout.id}`)
        break
      }

      default:
        console.log(`[webhook] Evenement ignore : ${event.type}`)
    }

  } catch (err: any) {
    console.error('[webhook] Erreur handler:', err.message, err.stack)
    return NextResponse.json({ error: 'Handler error', detail: err.message }, { status: 500 })
  }

  return NextResponse.json({ received: true })
}