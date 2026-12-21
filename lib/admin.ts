// lib/admin.ts
// Controle d'acces administrateur (cote serveur) : seul un compte de la liste ci-dessous est accepte.
import { NextRequest } from 'next/server'
import { adminAuth } from '@/lib/firebase-admin'

export const ADMIN_EMAILS = ['jeanluc.jolivet@sfr.fr']

export async function verifierAdmin(req: NextRequest) {
  const idToken = (req.headers.get('authorization') || '').replace('Bearer ', '')
  if (!idToken) return null
  try {
    const decoded = await adminAuth.verifyIdToken(idToken)
    const email = (decoded.email ?? '').toLowerCase()
    if (!ADMIN_EMAILS.includes(email)) return null
    return decoded
  } catch {
    return null
  }
}