// app/api/report-booking/route.ts
// POST /api/report-booking — Signalements lies au depot
//  - type "hote_absent"   : le client signale que l'hote etait absent -> versement GELE, VESTILIB tranche
//  - type "client_absent" : l'hote declare que le client ne s'est pas presente -> declaration horodatee,
//                           le versement n'est pas gele (l'hote est paye a J+7 sauf contestation du client)
import { NextRequest, NextResponse } from 'next/server'
import { adminDb, adminAuth } from '@/lib/firebase-admin'

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || ''
    const idToken = authHeader.replace('Bearer ', '')
    if (!idToken) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    const decoded = await adminAuth.verifyIdToken(idToken)

    const { bookingId, type } = await req.json()
    if (!bookingId || (type !== 'hote_absent' && type !== 'client_absent')) {
      return NextResponse.json({ error: 'bookingId et type requis' }, { status: 400 })
    }

    const bookingRef = adminDb.collection('bookings').doc(bookingId)
    const bookingDoc = await bookingRef.get()
    if (!bookingDoc.exists) {
      return NextResponse.json({ error: 'Reservation introuvable' }, { status: 404 })
    }
    const booking = bookingDoc.data()!

    // Pas avant le jour de la prestation (date de Paris)
    const aujourdhui = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
    if (!booking.date || aujourdhui < booking.date) {
      return NextResponse.json({ error: "Un signalement n'est possible qu'a partir du jour de la prestation." }, { status: 400 })
    }
    if (booking.status !== 'paid' || !booking.fondsRetenus) {
      return NextResponse.json({ error: 'Cette reservation ne peut pas faire l\'objet d\'un signalement.' }, { status: 409 })
    }
    if (booking.depositValidatedAt) {
      return NextResponse.json({ error: 'Le depot a deja ete valide.' }, { status: 409 })
    }
    if (booking.payoutStatus === 'verse') {
      return NextResponse.json({ error: 'Le versement a deja ete effectue.' }, { status: 409 })
    }

    const hostDoc = await adminDb.collection('hosts').doc(booking.hostId).get()
    const host = hostDoc.data()
    const hostPrivateDoc = await adminDb.collection('hosts').doc(booking.hostId).collection('private').doc('contact').get()
    const hostPrivate = hostPrivateDoc.data() ?? {}
    const hostNom = host ? `${host.prenom} ${host.nom}` : null

    // ── Le client signale que l'hote etait absent : versement gele ──
    if (type === 'hote_absent') {
      if (booking.customerEmail !== decoded.email) {
        return NextResponse.json({ error: 'forbidden' }, { status: 403 })
      }
      if (booking.payoutStatus === 'gele') {
        return NextResponse.json({ error: 'Signalement deja enregistre.' }, { status: 409 })
      }
      if (booking.payoutStatus !== 'retenu') {
        return NextResponse.json({ error: 'Cette reservation ne peut pas etre signalee.' }, { status: 409 })
      }

      await bookingRef.update({
        payoutStatus: 'gele',
        signalement:  { type: 'hote_absent', par: 'client', at: new Date() },
      })

      try {
        const { sendAlerteSignalement, sendSignalementAHote } = await import('@/lib/emails')
        await sendAlerteSignalement({
          type: 'hote_absent',
          bookingId,
          bookingCode:   booking.bookingCode ?? null,
          date:          booking.date ?? null,
          creneau:       booking.creneau ?? null,
          totalAmount:   booking.totalAmount ?? null,
          customerEmail: booking.customerEmail ?? null,
          hostNom,
          depositValidated: false,
        })
        if (hostPrivate.email) {
          await sendSignalementAHote({
            to:         hostPrivate.email,
            hostPrenom: host?.prenom ?? null,
            bookingCode: booking.bookingCode ?? null,
            date:       booking.date ?? null,
            creneau:    booking.creneau ?? null,
          })
        }
      } catch (emailErr: any) {
        console.error('[report-booking] Erreur email:', emailErr.message)
      }

      return NextResponse.json({ success: true })
    }

    // ── L'hote declare que le client ne s'est pas presente : declaration horodatee ──
    if (booking.hostId !== decoded.uid) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 })
    }
    if (booking.clientAbsentAt) {
      return NextResponse.json({ error: 'Absence deja declaree.' }, { status: 409 })
    }
    // Declaration possible seulement le jour de la prestation et le lendemain (date de Paris)
    const dernierJour = new Date(booking.date + 'T00:00:00Z')
    dernierJour.setUTCDate(dernierJour.getUTCDate() + 1)
    if (aujourdhui > dernierJour.toISOString().slice(0, 10)) {
      return NextResponse.json({ error: "Le delai pour declarer l'absence du client est depasse (24 h apres la prestation)." }, { status: 400 })
    }
    if (booking.payoutStatus !== 'retenu' && booking.payoutStatus !== 'gele') {
      return NextResponse.json({ error: 'Cette reservation ne peut pas etre signalee.' }, { status: 409 })
    }

    await bookingRef.update({
      clientAbsentAt: new Date(),
      clientAbsentBy: decoded.uid,
    })

    // Dernier jour pour contester : la veille du versement automatique (date + 6 jours, inclus)
    const limite = new Date(booking.date + 'T00:00:00Z')
    limite.setUTCDate(limite.getUTCDate() + 6)
    const limiteStr = limite.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }) + ' inclus'

    try {
      const { sendAlerteSignalement, sendClientAbsentAuClient } = await import('@/lib/emails')
      await sendAlerteSignalement({
        type: 'client_absent',
        bookingId,
        bookingCode:   booking.bookingCode ?? null,
        date:          booking.date ?? null,
        creneau:       booking.creneau ?? null,
        totalAmount:   booking.totalAmount ?? null,
        customerEmail: booking.customerEmail ?? null,
        hostNom,
        depositValidated: false,
      })
      if (booking.customerEmail) {
        await sendClientAbsentAuClient({
          to:          booking.customerEmail,
          bookingCode: booking.bookingCode ?? null,
          date:        booking.date ?? null,
          creneau:     booking.creneau ?? null,
          hostNom,
          limiteStr,
        })
      }
    } catch (emailErr: any) {
      console.error('[report-booking] Erreur email:', emailErr.message)
    }

    return NextResponse.json({ success: true })

  } catch (err: any) {
    console.error('[report-booking]', err)
    return NextResponse.json({ error: err.message ?? 'Erreur serveur' }, { status: 500 })
  }
}