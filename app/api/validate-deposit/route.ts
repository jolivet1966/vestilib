// app/api/validate-deposit/route.ts
// POST /api/validate-deposit — L'hote saisit le code remis par le client : le depot est valide.
// Le code est verifie uniquement ici, cote serveur (collection depositCodes fermee aux navigateurs).
import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { adminDb, adminAuth } from '@/lib/firebase-admin'
import { releaseHostPayout } from '@/lib/payout'

const MAX_ESSAIS = 5

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || ''
    const idToken = authHeader.replace('Bearer ', '')
    if (!idToken) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    const decoded = await adminAuth.verifyIdToken(idToken)

    const { bookingId, code } = await req.json()
    if (!bookingId || !/^\d{6}$/.test(String(code ?? ''))) {
      return NextResponse.json({ error: 'Saisissez le code a 6 chiffres.' }, { status: 400 })
    }

    const bookingRef = adminDb.collection('bookings').doc(bookingId)
    const bookingDoc = await bookingRef.get()
    if (!bookingDoc.exists) {
      return NextResponse.json({ error: 'Reservation introuvable' }, { status: 404 })
    }
    const booking = bookingDoc.data()!

    if (booking.hostId !== decoded.uid) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 })
    }
    if (booking.depositValidatedAt) {
      return NextResponse.json({ error: 'Depot deja valide.' }, { status: 409 })
    }
    if (booking.status !== 'paid') {
      return NextResponse.json({ error: "Le paiement de cette reservation n'est pas encore encaisse." }, { status: 409 })
    }

    // Pas avant le jour de la prestation (date de Paris)
    const aujourdhui = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
    if (!booking.date || aujourdhui < booking.date) {
      return NextResponse.json({ error: "La validation n'est possible qu'a partir du jour de la prestation." }, { status: 400 })
    }

    const codeRef = adminDb.collection('depositCodes').doc(bookingId)

    const resultat = await adminDb.runTransaction(async tx => {
      const snap = await tx.get(codeRef)
      if (!snap.exists) return { type: 'absent' as const }

      const data = snap.data()!
      const essais: number = data.attempts ?? 0
      if (essais >= MAX_ESSAIS) return { type: 'bloque' as const }

      const attendu = Buffer.from(String(data.code))
      const saisi   = Buffer.from(String(code))
      const correct = attendu.length === saisi.length && timingSafeEqual(attendu, saisi)

      if (!correct) {
        tx.update(codeRef, { attempts: essais + 1 })
        return { type: 'faux' as const, restants: MAX_ESSAIS - essais - 1 }
      }

      tx.update(codeRef, { usedAt: new Date() })
      tx.update(bookingRef, { depositValidatedAt: new Date(), depositValidatedBy: decoded.uid })
      return { type: 'ok' as const }
    })

    if (resultat.type === 'absent') {
      return NextResponse.json({ error: 'Aucun code pour cette reservation (reservation anterieure au systeme de code).' }, { status: 404 })
    }
    if (resultat.type === 'bloque') {
      return NextResponse.json({ error: 'Trop d\'essais. Contactez VESTILIB.' }, { status: 429 })
    }
    if (resultat.type === 'faux') {
      return NextResponse.json({
        error: `Code incorrect. ${resultat.restants} essai(s) restant(s).`,
        restants: resultat.restants,
      }, { status: 400 })
    }

    // Versement de la part de l'hote. En cas d'echec, la validation reste enregistree
    // et le cron reessaiera (il verse toute reservation validee dont le versement est encore "retenu").
    let verse = false
    try {
      const versement = await releaseHostPayout(bookingId)
      verse = versement.ok
      if (!versement.ok) console.warn('[validate-deposit] versement non effectue :', versement.reason)
    } catch (payoutErr: any) {
      console.error('[validate-deposit] erreur versement :', payoutErr.message)
    }

    return NextResponse.json({ success: true, verse })

  } catch (err: any) {
    console.error('[validate-deposit]', err)
    return NextResponse.json({ error: err.message ?? 'Erreur serveur' }, { status: 500 })
  }
}