'use client'
// app/admin/page.tsx — Arbitrage des signalements (reserve a l'administrateur)
import { useEffect, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from '@/lib/firebase'

type Item = {
  id: string; bookingCode: string | null; date: string | null; creneau: string | null
  totalAmount: number | null; hostEarns: number | null; customerEmail: string | null
  hostNom: string | null; signalementAt: string | null; clientAbsentAt: string | null
}

export default function AdminPage() {
  const [etat, setEtat] = useState<'chargement' | 'deconnecte' | 'interdit' | 'ok'>('chargement')
  const [items, setItems] = useState<Item[]>([])
  const [message, setMessage] = useState('')
  const [enCours, setEnCours] = useState<string | null>(null)

  const charger = async () => {
    const token = await auth.currentUser?.getIdToken()
    const res = await fetch('/api/admin/signalements', { headers: { Authorization: `Bearer ${token}` } })
    if (res.status === 403) { setEtat('interdit'); return }
    const data = await res.json()
    setItems(data.items ?? [])
    setEtat('ok')
  }

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, user => {
      if (!user) { setEtat('deconnecte'); return }
      charger().catch(() => setMessage('Erreur reseau.'))
    })
    return () => unsub()
  }, [])

  const arbitrer = async (bookingId: string, action: 'rembourser' | 'verser') => {
    const question = action === 'rembourser'
      ? "Rembourser le client integralement ? Cette action est definitive."
      : "Verser la part a l'hote ? Cette action est definitive."
    if (!window.confirm(question)) return
    setEnCours(bookingId); setMessage('')
    try {
      const token = await auth.currentUser?.getIdToken()
      const res = await fetch('/api/admin/resolve-signalement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ bookingId, action }),
      })
      const data = await res.json()
      if (!res.ok) { setMessage(data.error ?? 'Erreur.'); return }
      setItems(prev => prev.filter(i => i.id !== bookingId))
      setMessage(action === 'rembourser' ? 'Client rembourse.' : "Versement a l'hote effectue.")
    } catch { setMessage('Erreur reseau.') }
    finally { setEnCours(null) }
  }

  if (etat === 'chargement') return <main className="min-h-screen bg-white p-6 text-gray-600">Chargement...</main>
  if (etat === 'deconnecte') return <main className="min-h-screen bg-white p-6 text-gray-700">Connectez-vous sur vestilib.fr avec votre compte administrateur, puis revenez sur cette page.</main>
  if (etat === 'interdit') return <main className="min-h-screen bg-white p-6 text-gray-700">Acces reserve.</main>

  return (
    <main className="min-h-screen bg-white">
    <div className="max-w-2xl mx-auto p-4">
      <h1 className="text-xl font-bold text-[#0013FF] mb-1">Signalements a arbitrer</h1>
      <p className="text-sm text-gray-500 mb-4">Reservations dont le versement est gele.</p>
      {message && <p className="text-sm font-semibold text-[#0013FF] mb-4">{message}</p>}
      {items.length === 0 && <p className="text-sm text-gray-500">Aucun signalement en attente.</p>}

      <div className="space-y-3">
        {items.map(i => (
          <div key={i.id} className="bg-gray-50 border border-gray-200 rounded-2xl p-4">
            <p className="font-mono font-bold text-[#0013FF]">{i.bookingCode}</p>
            <p className="text-sm text-gray-600 mt-1">Date : {i.date} {i.creneau ? `(${i.creneau})` : ''}</p>
            <p className="text-sm text-gray-600">Client : {i.customerEmail}</p>
            <p className="text-sm text-gray-600">Hote : {i.hostNom}</p>
            <p className="text-sm text-gray-600">Montant paye : {i.totalAmount} EUR · part de l'hote : {i.hostEarns} EUR</p>
            <p className="text-sm text-gray-600">Signalement du client : {i.signalementAt ? new Date(i.signalementAt).toLocaleString('fr-FR') : '-'}</p>
            {i.clientAbsentAt && (
              <p className="text-sm font-semibold text-amber-600">L'hote a aussi declare l'absence du client.</p>
            )}
            <div className="flex gap-2 mt-3">
              <button onClick={() => arbitrer(i.id, 'rembourser')} disabled={enCours === i.id}
                className="flex-1 bg-red-50 text-red-600 text-sm font-bold py-2.5 rounded-xl hover:bg-red-100 disabled:opacity-50 transition-colors">
                Rembourser le client
              </button>
              <button onClick={() => arbitrer(i.id, 'verser')} disabled={enCours === i.id}
                className="flex-1 bg-[#0013FF] text-[#F5C84A] text-sm font-bold py-2.5 rounded-xl hover:bg-[#0C2447] disabled:opacity-50 transition-colors">
                Verser a l'hote
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
    </main>
  )
}