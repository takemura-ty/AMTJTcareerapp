import type { NextApiRequest, NextApiResponse } from 'next'
import { deleteStorageFileIfNeeded } from '../../lib/storage'
import { deleteClinicBrochure, getClinicBrochure, linkClinicBrochureName, saveClinicBrochure } from '../../lib/repositories'
import { isSupabaseConfigured, isSupabaseWriteConfigured, getSupabaseServerClient } from '../../lib/supabase'
import { requireApiRole } from '../../lib/apiAuth'

function normalizeClinicName(name: string) {
  return name.toLowerCase().replace(/[\s　()（）・.,，、\-ー]/g, '')
}

function isSimilarClinicName(source: string, candidate: string) {
  const normalizedSource = normalizeClinicName(source)
  const normalizedCandidate = normalizeClinicName(candidate)
  if (!normalizedSource || normalizedSource === normalizedCandidate) return false
  const shortestLength = Math.min(normalizedSource.length, normalizedCandidate.length)
  return shortestLength >= 3 && (
    normalizedSource.includes(normalizedCandidate) || normalizedCandidate.includes(normalizedSource)
  )
}

async function getSimilarClinicNames(clinicName: string) {
  const supabase = getSupabaseServerClient()
  if (!supabase) return []

  const { data, error } = await supabase.from('reports').select('company')
  if (error || !data) return []

  return [...new Set(data.map(report => report.company).filter(name => isSimilarClinicName(clinicName, name)))].sort()
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const requiredRoles = req.method === 'GET' ? ['student', 'staff'] as const : ['staff'] as const
  if (!await requireApiRole(req, res, [...requiredRoles])) return

  if (req.method === 'GET') {
    const clinicName = String(req.query.clinicName || '').trim()
    if (!clinicName) return res.status(400).json({ error: 'clinicName is required' })

    const brochure = await getClinicBrochure(clinicName)
    const similarClinicNames = brochure ? [] : await getSimilarClinicNames(clinicName)
    return res.status(200).json({ brochure, similarClinicNames })
  }

  if (!isSupabaseConfigured() || !isSupabaseWriteConfigured()) {
    return res.status(503).json({ error: '治療院パンフレットの管理には Supabase の接続設定と SUPABASE_SERVICE_ROLE_KEY が必要です。' })
  }

  try {
    if (req.method === 'POST') {
      const { clinicName, pdfUrl, fileName } = req.body || {}
      if (typeof clinicName !== 'string' || !clinicName.trim() || typeof pdfUrl !== 'string' || !pdfUrl) {
        return res.status(400).json({ error: '治療院名とPDFを確認してください。' })
      }
      const brochure = await saveClinicBrochure({ clinicName: clinicName.trim(), pdfUrl, fileName })
      return res.status(200).json({ brochure, similarClinicNames: await getSimilarClinicNames(clinicName) })
    }

    if (req.method === 'PATCH') {
      const { clinicName, brochureId } = req.body || {}
      if (typeof clinicName !== 'string' || !clinicName.trim() || typeof brochureId !== 'string' || !brochureId) {
        return res.status(400).json({ error: '治療院名を確認してください。' })
      }
      await linkClinicBrochureName(clinicName.trim(), brochureId)
      return res.status(200).json({ ok: true })
    }

    if (req.method === 'DELETE') {
      const clinicName = String(req.query.clinicName || '').trim()
      if (!clinicName) return res.status(400).json({ error: 'clinicName is required' })
      const deleted = await deleteClinicBrochure(clinicName)
      await deleteStorageFileIfNeeded(deleted?.pdf_url)
      return res.status(200).json({ ok: true })
    }
  } catch (error) {
    console.error('Clinic brochure operation failed', error)
    return res.status(500).json({ error: '治療院パンフレットを更新できませんでした。' })
  }

  return res.status(405).json({ error: 'Method not allowed' })
}