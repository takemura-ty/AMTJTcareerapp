import { Report, Workshop, workshops as mockWorkshops } from './data'
import { defaultJobHuntingTips, JobHuntingTip, JobHuntingTipKey, mergeJobHuntingTips } from './jobHuntingTips'
import { normalizePrefecture } from './reportGroups'
import { getSupabaseServerClient, isSupabaseConfigured } from './supabase'
import { createSignedStorageUrl } from './storage'

type ReportRow = {
  id: string
  company: string
  sub_company: string | null
  region: string
  city: string | null
  type: Report['type']
  date: string
  major: Report['major']
  updated_at: string | null
  supervisor_impression: string | null
  staff_impression: string | null
  clinic_impression: string | null
  other_notes: string | null
  interview_wish: string | null
  advice: string | null
  interviewer_count: string | null
  interviewer: string | null
  exam_contents: string | null
  questions_asked: string | null
  written_practical_exam: string | null
  result: string | null
  result_notification: string | null
}

type WorkshopRow = {
  id: string
  title: string
  date: string
  pdf_url: string | null
  file_name: string | null
  updated_at: string | null
}

type JobHuntingTipRow = {
  key: JobHuntingTipKey
  title: string
  blob_url: string | null
  file_name: string | null
  updated_at: string | null
}

type ClinicBrochureRow = {
  id: string
  pdf_url: string
  file_name: string | null
  updated_at: string | null
}

export type ClinicBrochure = {
  id: string
  pdfUrl?: string
  fileName?: string
  updatedAt?: string
}

const mockWorkshopKeys = new Set([
  '最新治療事例|2026-06-01',
  '治療技術セミナー|2026-05-10',
  '就職対策講座|2026-03-15'
])

function mapReportRow(row: ReportRow): Report {
  return {
    id: row.id,
    company: row.company,
    subCompany: row.sub_company || undefined,
    region: normalizePrefecture(row.region),
    city: row.city || undefined,
    type: row.type,
    date: row.date,
    major: row.major,
    updatedAt: row.updated_at || undefined,
    supervisorImpression: row.supervisor_impression || undefined,
    staffImpression: row.staff_impression || undefined,
    clinicImpression: row.clinic_impression || undefined,
    otherNotes: row.other_notes || undefined,
    interviewWish: row.interview_wish || undefined,
    advice: row.advice || undefined,
    interviewerCount: row.interviewer_count || undefined,
    interviewer: row.interviewer || undefined,
    examContents: row.exam_contents || undefined,
    questionsAsked: row.questions_asked || undefined,
    writtenPracticalExam: row.written_practical_exam || undefined,
    result: row.result || undefined,
    resultNotification: row.result_notification || undefined
  }
}

function mapWorkshopRow(row: WorkshopRow): Workshop {
  return {
    id: row.id,
    title: row.title,
    date: row.date,
    pdfUrl: row.pdf_url?.startsWith('/pdfs/') ? undefined : row.pdf_url || undefined,
    fileName: row.file_name || undefined,
    updatedAt: row.updated_at || undefined
  }
}

function mapJobHuntingTipRow(row: JobHuntingTipRow): JobHuntingTip {
  return {
    key: row.key,
    title: row.title,
    pdfUrl: row.blob_url || undefined,
    fileName: row.file_name || undefined,
    updatedAt: row.updated_at || undefined
  }
}

async function mapWorkshopRowWithSignedUrl(row: WorkshopRow): Promise<Workshop> {
  const workshop = mapWorkshopRow(row)
  return { ...workshop, pdfUrl: await createSignedStorageUrl(row.pdf_url) }
}

async function mapJobHuntingTipRowWithSignedUrl(row: JobHuntingTipRow): Promise<JobHuntingTip> {
  const tip = mapJobHuntingTipRow(row)
  return { ...tip, pdfUrl: await createSignedStorageUrl(row.blob_url) }
}

async function mapClinicBrochureRowWithSignedUrl(row: ClinicBrochureRow): Promise<ClinicBrochure> {
  return {
    id: row.id,
    pdfUrl: await createSignedStorageUrl(row.pdf_url),
    fileName: row.file_name || undefined,
    updatedAt: row.updated_at || undefined
  }
}

export async function getClinicBrochure(clinicName: string) {
  const supabase = getSupabaseServerClient()
  if (!supabase || !clinicName) return null

  const { data: name, error: nameError } = await supabase
    .from('clinic_brochure_names')
    .select('brochure_id')
    .eq('clinic_name', clinicName)
    .maybeSingle()
  if (nameError || !name) return null

  const { data: brochure, error: brochureError } = await supabase
    .from('clinic_brochures')
    .select('id, pdf_url, file_name, updated_at')
    .eq('id', name.brochure_id)
    .maybeSingle()
  if (brochureError || !brochure) return null

  return mapClinicBrochureRowWithSignedUrl(brochure)
}

export async function saveClinicBrochure(input: { clinicName: string; pdfUrl: string; fileName?: string }) {
  const supabase = getSupabaseServerClient()
  if (!supabase) throw new Error('Supabase is not configured')

  const { data: existingName, error: existingNameError } = await supabase
    .from('clinic_brochure_names')
    .select('brochure_id')
    .eq('clinic_name', input.clinicName)
    .maybeSingle()
  if (existingNameError) throw existingNameError

  const timestamp = new Date().toISOString()
  if (existingName) {
    const { data, error } = await supabase
      .from('clinic_brochures')
      .update({ pdf_url: input.pdfUrl, file_name: input.fileName || null, updated_at: timestamp })
      .eq('id', existingName.brochure_id)
      .select('id, pdf_url, file_name, updated_at')
      .single()
    if (error || !data) throw error || new Error('Failed to update clinic brochure')
    return mapClinicBrochureRowWithSignedUrl(data)
  }

  const { data, error } = await supabase
    .from('clinic_brochures')
    .insert({ id: crypto.randomUUID(), pdf_url: input.pdfUrl, file_name: input.fileName || null, updated_at: timestamp })
    .select('id, pdf_url, file_name, updated_at')
    .single()
  if (error || !data) throw error || new Error('Failed to create clinic brochure')

  const { error: linkError } = await supabase
    .from('clinic_brochure_names')
    .insert({ clinic_name: input.clinicName, brochure_id: data.id })
  if (linkError) throw linkError
  return mapClinicBrochureRowWithSignedUrl(data)
}

export async function linkClinicBrochureName(clinicName: string, brochureId: string) {
  const supabase = getSupabaseServerClient()
  if (!supabase) throw new Error('Supabase is not configured')

  const { error } = await supabase
    .from('clinic_brochure_names')
    .upsert({ clinic_name: clinicName, brochure_id: brochureId }, { onConflict: 'clinic_name' })
  if (error) throw error
}

export async function deleteClinicBrochure(clinicName: string) {
  const supabase = getSupabaseServerClient()
  if (!supabase) throw new Error('Supabase is not configured')

  const { data: name, error: nameError } = await supabase
    .from('clinic_brochure_names')
    .select('brochure_id')
    .eq('clinic_name', clinicName)
    .maybeSingle()
  if (nameError) throw nameError
  if (!name) return null

  const { data: brochure, error: brochureError } = await supabase
    .from('clinic_brochures')
    .delete()
    .eq('id', name.brochure_id)
    .select('id, pdf_url, file_name, updated_at')
    .maybeSingle()
  if (brochureError) throw brochureError
  return brochure || null
}

export async function getReports() {
  if (!isSupabaseConfigured()) {
    return []
  }

  const supabase = getSupabaseServerClient()
  if (!supabase) {
    return []
  }

  const { data, error } = await supabase
    .from('reports')
    .select('id, company, sub_company, region, city, type, date, major, updated_at, supervisor_impression, staff_impression, clinic_impression, other_notes, interview_wish, advice')
    .order('date', { ascending: false })

  if (error || !data) {
    console.error('Failed to fetch reports from Supabase:', error)
    return []
  }

  const { data: interviewFields, error: interviewFieldsError } = await supabase
    .from('reports')
    .select('id, interviewer_count, interviewer, exam_contents, questions_asked, written_practical_exam, result, result_notification')
    .eq('type', 'interview')

  if (interviewFieldsError) {
    console.warn('Failed to fetch interview-specific report fields:', interviewFieldsError)
    return data.map(mapReportRow)
  }

  const interviewFieldsById = new Map((interviewFields || []).map(report => [report.id, report]))
  return data.map(report => mapReportRow({ ...report, ...interviewFieldsById.get(report.id) }))
}

export type ReportImportRow = Omit<Report, 'id' | 'type' | 'updatedAt'>

export type ReportImportResult = {
  inserted: number
  skipped: number
}

export type ReportUpdate = Partial<Pick<Report,
  'company' | 'region' | 'city' | 'date' | 'major' |
  'supervisorImpression' | 'staffImpression' | 'clinicImpression' |
  'otherNotes' | 'interviewWish' | 'advice' | 'interviewerCount' |
  'interviewer' | 'examContents' | 'questionsAsked' | 'writtenPracticalExam' |
  'result' | 'resultNotification'
>>

export async function updateReports(ids: string[], update: ReportUpdate) {
  const supabase = getSupabaseServerClient()
  if (!supabase) {
    throw new Error('Supabase is not configured')
  }

  let updateIds = ids
  if (update.company !== undefined) {
    const { data: sourceReports, error: sourceError } = await supabase
      .from('reports')
      .select('id, type, date, major')
      .in('id', ids)
    if (sourceError) {
      throw sourceError
    }

    const { data: destinationReports, error: destinationError } = await supabase
      .from('reports')
      .select('id, date, major')
      .eq('company', update.company)
      .eq('type', 'visit')
    if (destinationError) {
      throw destinationError
    }

    const destinationKeys = new Set(
      (destinationReports || [])
        .filter(report => !ids.includes(report.id))
        .map(report => `${report.date}\u0000${report.major}`)
    )
    const duplicateIds = (sourceReports || [])
      .filter(report => report.type === 'visit' && destinationKeys.has(`${report.date}\u0000${report.major}`))
      .map(report => report.id)

    if (duplicateIds.length) {
      const { error: deleteError } = await supabase.from('reports').delete().in('id', duplicateIds)
      if (deleteError) {
        throw deleteError
      }
      updateIds = ids.filter(id => !duplicateIds.includes(id))
    }
  }

  const rows = {
    ...(update.company !== undefined ? { company: update.company } : {}),
    ...(update.region !== undefined ? { region: normalizePrefecture(update.region) } : {}),
    ...(update.city !== undefined ? { city: update.city || null } : {}),
    ...(update.date !== undefined ? { date: update.date } : {}),
    ...(update.major !== undefined ? { major: update.major } : {}),
    ...(update.supervisorImpression !== undefined ? { supervisor_impression: update.supervisorImpression || null } : {}),
    ...(update.staffImpression !== undefined ? { staff_impression: update.staffImpression || null } : {}),
    ...(update.clinicImpression !== undefined ? { clinic_impression: update.clinicImpression || null } : {}),
    ...(update.otherNotes !== undefined ? { other_notes: update.otherNotes || null } : {}),
    ...(update.interviewWish !== undefined ? { interview_wish: update.interviewWish || null } : {}),
    ...(update.advice !== undefined ? { advice: update.advice || null } : {}),
    ...(update.interviewerCount !== undefined ? { interviewer_count: update.interviewerCount || null } : {}),
    ...(update.interviewer !== undefined ? { interviewer: update.interviewer || null } : {}),
    ...(update.examContents !== undefined ? { exam_contents: update.examContents || null } : {}),
    ...(update.questionsAsked !== undefined ? { questions_asked: update.questionsAsked || null } : {}),
    ...(update.writtenPracticalExam !== undefined ? { written_practical_exam: update.writtenPracticalExam || null } : {}),
    ...(update.result !== undefined ? { result: update.result || null } : {}),
    ...(update.resultNotification !== undefined ? { result_notification: update.resultNotification || null } : {})
  }

  if (!updateIds.length || !Object.keys(rows).length) {
    return []
  }

  const { data, error } = await supabase
    .from('reports')
    .update(rows)
    .in('id', updateIds)
    .select('id, company, sub_company, region, city, type, date, major, updated_at, supervisor_impression, staff_impression, clinic_impression, other_notes, interview_wish, advice')

  if (error) {
    throw error
  }

  return (data || []).map(mapReportRow)
}

export async function deleteReport(id: string) {
  const supabase = getSupabaseServerClient()
  if (!supabase) {
    throw new Error('Supabase is not configured')
  }

  const { error } = await supabase
    .from('reports')
    .delete()
    .eq('id', id)

  if (error) {
    throw error
  }
}

export async function importReports(reports: ReportImportRow[], type: Report['type']): Promise<ReportImportResult> {
  const supabase = getSupabaseServerClient()
  if (!supabase) {
    throw new Error('Supabase is not configured')
  }

  const { data: existingReports, error: selectError } = await supabase
    .from('reports')
    .select('supervisor_impression, questions_asked')
    .eq('type', type)

  if (selectError) {
    throw selectError
  }

  const importedReportKey = (report: ReportImportRow) => type === 'visit'
    ? report.supervisorImpression.trim()
    : report.questionsAsked.trim()
  const existingReportKey = (report: { supervisor_impression: string | null; questions_asked: string | null }) => type === 'visit'
    ? (report.supervisor_impression || '').trim()
    : (report.questions_asked || '').trim()
  const existingKeys = new Set((existingReports || []).map(existingReportKey))
  const newReports = reports.filter((report) => {
    const key = importedReportKey(report)
    if (existingKeys.has(key)) {
      return false
    }
    existingKeys.add(key)
    return true
  })

  if (!newReports.length) {
    return { inserted: 0, skipped: reports.length }
  }

  const updatedAt = new Date().toISOString()
  const rows = newReports.map((report) => ({
    id: crypto.randomUUID(),
    company: report.company,
    sub_company: null,
    region: report.region,
    city: report.city || null,
    type,
    date: report.date,
    major: report.major,
    updated_at: updatedAt,
    supervisor_impression: report.supervisorImpression || null,
    staff_impression: report.staffImpression || null,
    clinic_impression: report.clinicImpression || null,
    other_notes: report.otherNotes || null,
    interview_wish: report.interviewWish || null,
    advice: report.advice || null,
    interviewer_count: report.interviewerCount || null,
    interviewer: report.interviewer || null,
    exam_contents: report.examContents || null,
    questions_asked: report.questionsAsked || null,
    written_practical_exam: report.writtenPracticalExam || null,
    result: report.result || null,
    result_notification: report.resultNotification || null
  }))

  const { error: insertError } = await supabase.from('reports').insert(rows)
  if (insertError) {
    throw insertError
  }

  return { inserted: rows.length, skipped: reports.length - rows.length }
}

export async function getWorkshops() {
  if (!isSupabaseConfigured()) {
    return mockWorkshops
  }

  const supabase = getSupabaseServerClient()
  if (!supabase) {
    return mockWorkshops
  }

  const { data, error } = await supabase
    .from('workshops')
    .select('id, title, date, pdf_url, file_name, updated_at')
    .order('date', { ascending: false })

  if (error || !data) {
    console.error('Failed to fetch workshops from Supabase:', error)
    return mockWorkshops
  }

  const workshops = await Promise.all(data.map(mapWorkshopRowWithSignedUrl))
  return workshops.filter((workshop) => !mockWorkshopKeys.has(`${workshop.title}|${workshop.date}`))
}

export async function createWorkshop(input: { title: string; date: string; pdfUrl: string; fileName?: string }) {
  const supabase = getSupabaseServerClient()
  if (!supabase) {
    throw new Error('Supabase is not configured')
  }

  const row = {
    id: crypto.randomUUID(),
    title: input.title,
    date: input.date,
    pdf_url: input.pdfUrl,
    file_name: input.fileName || null,
    updated_at: new Date().toISOString()
  }

  const { data, error } = await supabase
    .from('workshops')
    .insert(row)
    .select('id, title, date, pdf_url, file_name, updated_at')
    .single()

  if (error || !data) {
    throw error || new Error('Failed to create workshop')
  }

  return mapWorkshopRowWithSignedUrl(data)
}

export async function updateWorkshop(id: string, input: { title: string; date: string }) {
  const supabase = getSupabaseServerClient()
  if (!supabase) {
    throw new Error('Supabase is not configured')
  }

  const { data, error } = await supabase
    .from('workshops')
    .update({
      title: input.title,
      date: input.date,
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .select('id, title, date, pdf_url, file_name, updated_at')
    .single()

  if (error || !data) {
    throw error || new Error('Failed to update workshop')
  }

  return mapWorkshopRowWithSignedUrl(data)
}

export async function deleteWorkshop(id: string) {
  const supabase = getSupabaseServerClient()
  if (!supabase) {
    throw new Error('Supabase is not configured')
  }

  const { data, error } = await supabase
    .from('workshops')
    .delete()
    .eq('id', id)
    .select('id, title, date, pdf_url, file_name, updated_at')
    .single()

  if (error) {
    throw error
  }

  return data ? mapWorkshopRowWithSignedUrl(data) : null
}

export async function getJobHuntingTips() {
  if (!isSupabaseConfigured()) {
    return defaultJobHuntingTips
  }

  const supabase = getSupabaseServerClient()
  if (!supabase) {
    return defaultJobHuntingTips
  }

  const { data, error } = await supabase
    .from('job_hunting_tips')
    .select('key, title, blob_url, file_name, updated_at')

  if (error || !data) {
    console.error('Failed to fetch job hunting tips from Supabase:', error)
    return defaultJobHuntingTips
  }

  return mergeJobHuntingTips(await Promise.all(data.map(mapJobHuntingTipRowWithSignedUrl)))
}

export async function upsertJobHuntingTip(input: { key: JobHuntingTipKey; title: string; pdfUrl: string; fileName?: string }) {
  const supabase = getSupabaseServerClient()
  if (!supabase) {
    throw new Error('Supabase is not configured')
  }

  const row = {
    key: input.key,
    title: input.title,
    blob_url: input.pdfUrl,
    file_name: input.fileName || null,
    updated_at: new Date().toISOString()
  }

  const { data, error } = await supabase
    .from('job_hunting_tips')
    .upsert(row, { onConflict: 'key' })
    .select('key, title, blob_url, file_name, updated_at')
    .single()

  if (error || !data) {
    throw error || new Error('Failed to upsert job hunting tip')
  }

  return mapJobHuntingTipRowWithSignedUrl(data)
}

export async function deleteJobHuntingTip(key: JobHuntingTipKey) {
  const supabase = getSupabaseServerClient()
  if (!supabase) {
    throw new Error('Supabase is not configured')
  }

  const { data, error } = await supabase
    .from('job_hunting_tips')
    .delete()
    .eq('key', key)
    .select('key, title, blob_url, file_name, updated_at')
    .single()

  if (error) {
    throw error
  }

  return data ? mapJobHuntingTipRowWithSignedUrl(data) : null
}