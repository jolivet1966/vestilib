import { NextRequest, NextResponse } from 'next/server'
import { adminDb } from '@/lib/firebase-admin'
import { sendNotificationHoteDemandeReservation } from '@/lib/emails'
import { checkRateLimit, getClientIp } from '@/lib/rateLimit'
import { calculerTotalSecurise } from '@/lib/tarifs'

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req)
    const rate = await checkRateLimit('request-booking', ip, 15)
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Merci de patienter ${rate.retryAfterSeconds}s avant une nouvelle demande.` },
        { status: 429 }
      )
    }

    const body = await req.json()
    const {
      hostId, customerEmail, date, creneau,
      prestations, description,
    } = body

    if (!hostId || !customerEmail || !date || !creneau || !prestations || !Array.isArray(prestations) || prestations.length === 0) {
      return NextResponse.json({ error: 'Champs requis manquants' }, { status: 400 })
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
    const { total: totalAmount, hostEarns } = calculerTotalSecurise(prestations)

    // Recuperer les infos hote
    const hostDoc = await adminDb.collection('hosts').doc(hostId).get()
    if (!hostDoc.exists) {
      return NextResponse.json({ error: 'Hote introuvable' }, { status: 404 })
    }
    const host = hostDoc.data()!
    const hostPrivateDoc = await adminDb.collection('hosts').doc(hostId).collection('private').doc('contact').get()
    const hostPrivate = hostPrivateDoc.data() ?? {}

    // Generer un code de reservation
    const bookingCode = 'VST-' + Math.random().toString(36).substring(2, 8).toUpperCase()

    // Creer la reservation en attente
    const bookingRef = await adminDb.collection('bookings').add({
      hostId,
      bookingCode,
      customerEmail,
      date,
      creneau,
      prestations,
      totalAmount,
      hostEarns,
      description,
      status: 'awaiting_approval',
      createdAt: new Date(),
    })

    // Envoyer email notification a l hote
    await sendNotificationHoteDemandeReservation({
      to: hostPrivate.email,
      hostPrenom: host.prenom,
      bookingCode,
      bookingId: bookingRef.id,
      customerEmail,
      date,
      creneau,
      totalAmount: totalAmount.toString(),
      description,
    })

    return NextResponse.json({ success: true, bookingId: bookingRef.id, bookingCode })

  } catch (err: any) {
    console.error('[request-booking]', err)
    return NextResponse.json({ error: err.message ?? 'Erreur serveur' }, { status: 500 })
  }
}