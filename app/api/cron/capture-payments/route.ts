// app/api/cron/capture-payments/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { adminDb } from '@/lib/firebase-admin'
import { stripe } from '@/lib/stripe'
import { sendPush } from '@/lib/push'
import { releaseHostPayout } from '@/lib/payout'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  // Vérifier le token cron
  const authHeader = req.headers.get('authorization')
  // Sans secret configure dans Vercel, l'appel est refuse (jamais de comparaison avec "Bearer undefined")
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Non autorise' }, { status: 401 })
  }

  try {
    const maintenant = new Date()
    const dans48h = new Date(maintenant.getTime() + 48 * 60 * 60 * 1000)

    // Chercher toutes les réservations autorisées dont la date est dans moins de 48h
    const snap = await adminDb.collection('bookings')
      .where('status', '==', 'authorized')
      .get()

    let captured = 0
    let errors = 0

    for (const doc of snap.docs) {
      const booking = doc.data()

      if (!booking.date || !booking.stripePaymentIntentId) continue

      const datePrestation = new Date(booking.date + 'T00:00:00')

      // Si la prestation est dans moins de 48h
      if (datePrestation <= dans48h) {
        try {
          // Capturer le paiement Stripe
          const piCapture: any = await stripe.paymentIntents.capture(booking.stripePaymentIntentId)
          const chargeId: string | null =
            typeof piCapture.latest_charge === 'string' ? piCapture.latest_charge : (piCapture.latest_charge?.id ?? null)

          // Récupérer les coordonnées de l'hôte pour les copier sur la réservation
          const hostDoc = await adminDb.collection('hosts').doc(booking.hostId).get()
          const hostPrivateDoc = await adminDb.collection('hosts').doc(booking.hostId).collection('private').doc('contact').get()
          const host = hostDoc.data()
          const hostPrivate = hostPrivateDoc.data() ?? {}

          // Mettre à jour Firestore
          await doc.ref.update({
            status: 'paid',
            capturedAt: new Date(),
            stripeChargeId: chargeId,
            hostEmail: hostPrivate.email ?? null,
            hostTelephone: hostPrivate.telephone ?? null,
          })

          console.log(`[cron] Paiement capture : ${doc.id} (${booking.bookingCode})`)
          captured++

          // Envoyer email de confirmation
          try {
            const { sendConfirmationUser, sendNotificationHote } = await import('@/lib/emails')
            const bookingCode = booking.bookingCode ?? ''

            if (booking.customerEmail && host) {
              await sendConfirmationUser({
                to: booking.customerEmail,
                bookingCode,
                totalAmount: booking.totalAmount,
                hostNom: `${host.prenom} ${host.nom}`,
                hostAdresse: host.adresse ?? '',
                hostVille: host.ville ?? '',
                date: booking.date ?? null,
                creneau: booking.creneau ?? null,
              })
            }

            if (hostPrivate.email) {
              await sendNotificationHote({
                to: hostPrivate.email,
                hostPrenom: host?.prenom ?? '',
                bookingCode,
                totalAmount: booking.totalAmount?.toString() ?? '0',
                hostEarns: booking.hostEarns?.toString() ?? '0',
                customerEmail: booking.customerEmail ?? null,
                date: booking.date ?? null,
                creneau: booking.creneau ?? null,
              })
            }
          } catch (emailErr: any) {
            console.error('[cron] Erreur email:', emailErr.message)
          }

          if (booking.customerEmail) {
            await sendPush({
              userEmail: booking.customerEmail,
              title: 'Reservation confirmee',
              body: `Votre reservation ${booking.bookingCode ?? ''} est confirmee !`,
              url: `${process.env.NEXT_PUBLIC_APP_URL ?? 'https://vestilib-z8oc.vercel.app'}/profil`,
            })
          }
          if (hostPrivate.email) {
            await sendPush({
              userEmail: hostPrivate.email,
              title: 'Nouvelle reservation',
              body: `Vous avez recu une nouvelle reservation (${booking.bookingCode ?? ''}).`,
              url: `${process.env.NEXT_PUBLIC_APP_URL ?? 'https://vestilib-z8oc.vercel.app'}/host/dashboard`,
            })
          }

        } catch (err: any) {
          console.error(`[cron] Erreur capture ${doc.id}:`, err.message)
          errors++

          // Alerte VESTILIB, une seule fois par reservation (le cron reessaie chaque heure)
          try {
            const premiereAlerte = !booking.captureFailedAt
            await doc.ref.update({
              captureAttempts: (booking.captureAttempts ?? 0) + 1,
              captureError:    String(err.message ?? 'erreur inconnue').slice(0, 300),
            })
            if (premiereAlerte) {
              const hostDocAlerte = await adminDb.collection('hosts').doc(booking.hostId).get()
              const hostAlerte = hostDocAlerte.data()
              const { sendAlerteCaptureEchec, sendEchecPaiementClient, sendEchecPaiementHote } = await import('@/lib/emails')
              await sendAlerteCaptureEchec({
                bookingId:     doc.id,
                bookingCode:   booking.bookingCode ?? null,
                date:          booking.date ?? null,
                creneau:       booking.creneau ?? null,
                totalAmount:   booking.totalAmount ?? null,
                customerEmail: booking.customerEmail ?? null,
                hostNom:       hostAlerte ? `${hostAlerte.prenom} ${hostAlerte.nom}` : null,
                erreur:        String(err.message ?? 'erreur inconnue'),
              })
              // Prevenir aussi le client et l'hote (une seule fois). Un echec d'envoi ici ne bloque rien.
              try {
                if (booking.customerEmail) {
                  await sendEchecPaiementClient({
                    to:          booking.customerEmail,
                    bookingCode: booking.bookingCode ?? null,
                    date:        booking.date ?? null,
                    creneau:     booking.creneau ?? null,
                  })
                }
              } catch (clientErr: any) {
                console.error(`[cron] Erreur email client ${doc.id}:`, clientErr.message)
              }
              try {
                const hostPrivateAlerte = (await adminDb.collection('hosts').doc(booking.hostId).collection('private').doc('contact').get()).data() ?? {}
                if (hostPrivateAlerte.email) {
                  await sendEchecPaiementHote({
                    to:          hostPrivateAlerte.email,
                    hostPrenom:  hostAlerte?.prenom ?? null,
                    bookingCode: booking.bookingCode ?? null,
                    date:        booking.date ?? null,
                    creneau:     booking.creneau ?? null,
                  })
                }
              } catch (hoteErr: any) {
                console.error(`[cron] Erreur email hote ${doc.id}:`, hoteErr.message)
              }
              // Marque l'alerte comme envoyee seulement apres l'envoi : si l'email echoue, il est retente
              await doc.ref.update({ captureFailedAt: new Date() })
            }
          } catch (alerteErr: any) {
            console.error(`[cron] Erreur alerte ${doc.id}:`, alerteErr.message)
          }
        }
      }
    }

    // Versement des hotes (fonds retenus) : depot valide par le code, ou 7 jours apres la date du depot
    const limite7j = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
    const payees = await adminDb.collection('bookings').where('status', '==', 'paid').get()
    let released = 0
    let releaseErrors = 0

    for (const doc of payees.docs) {
      const booking = doc.data()
      if (!booking.fondsRetenus || booking.payoutStatus !== 'retenu') continue

      const valide = !!booking.depositValidatedAt
      const delaiEcoule = !!booking.date && booking.date <= limite7j
      if (!valide && !delaiEcoule) continue

      try {
        const res = await releaseHostPayout(doc.id)
        if (res.ok) {
          released++
          console.log(`[cron] Versement hote effectue : ${doc.id} (${booking.bookingCode})`)
        } else {
          console.warn(`[cron] Versement non effectue ${doc.id} : ${res.reason}`)
        }
      } catch (err: any) {
        console.error(`[cron] Erreur versement ${doc.id}:`, err.message)
        releaseErrors++
      }
    }

    return NextResponse.json({ success: true, captured, errors, released, releaseErrors })
  } catch (err: any) {
    console.error('[cron]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}