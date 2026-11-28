// Fonction serverless Vercel : POST /api/chat
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { handleChat } from '../server/chat'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ ok: false, error: 'bad_request', message: 'POST uniquement.' })
  }
  const forwarded = req.headers['x-forwarded-for']
  const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() || 'unknown'
  const { status, json } = await handleChat(req.body, ip)
  res.status(status).json(json)
}
