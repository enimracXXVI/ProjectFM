import { supabase } from '../../lib/supabase'
import type { Career } from '../db'
import { check } from './client'
import { saveScouting } from './staff'

export async function listCareers(): Promise<Career[]> {
  return check(await supabase.from('careers').select('*').order('created_at'))
}

export type NewCareer = Pick<Career, 'name' | 'club' | 'nation' | 'start_season' | 'current_season'>

export async function createCareer(input: NewCareer): Promise<Career> {
  return check(await supabase.from('careers').insert(input).select().single())
}

export type CareerImageSlot = 'crest_url' | 'kit_home_url' | 'kit_away_url' | 'kit_third_url'

export async function updateCareer(
  id: string,
  patch: Partial<NewCareer> & Partial<Record<CareerImageSlot, string | null>>,
): Promise<Career> {
  return check(await supabase.from('careers').update(patch).eq('id', id).select().single())
}

export async function deleteCareer(id: string): Promise<void> {
  check(await supabase.from('careers').delete().eq('id', id))
}

export interface FreshStart {
  /** Squad players, their history and the import log. */
  squad: boolean
  /** Staff and the scouting network (scouts, heads of region). */
  staff: boolean
}

/**
 * Clears a career's data for a fresh start. The career itself, its crest and kits, and
 * Settings stay. The world database is removed separately (deleteWorld).
 */
export async function startFresh(career: Career, what: FreshStart): Promise<void> {
  if (what.squad) {
    // Snapshots go with their players
    check(await supabase.from('players').delete().eq('career_id', career.id))
    check(await supabase.from('imports').delete().eq('career_id', career.id))
  }
  if (what.staff) {
    check(await supabase.from('staff').delete().eq('career_id', career.id))
    await saveScouting(career.id, {})
  }
}

export const BUCKET = 'career-images'

/** Path inside the bucket from a public URL, so old files can be deleted. */
export function storagePath(url: string | null): string | null {
  const marker = `/object/public/${BUCKET}/`
  const i = url?.indexOf(marker) ?? -1
  return url && i >= 0 ? decodeURIComponent(url.slice(i + marker.length)) : null
}

/** Uploads a crest/kit image, stores its URL on the career and removes the previous file. */
export async function setCareerImage(
  career: Career,
  slot: CareerImageSlot,
  file: Blob | null,
): Promise<Career> {
  let url: string | null = null
  if (file) {
    const { data: auth } = await supabase.auth.getSession()
    const user = auth.session?.user
    if (!user) throw new Error('Not signed in')
    const ext = file.type === 'image/svg+xml' ? 'svg' : file.type.split('/')[1] || 'png'
    const path = `${user.id}/${career.id}/${slot.replace('_url', '')}-${Date.now()}.${ext}`
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, { contentType: file.type, cacheControl: '31536000' })
    if (error) throw new Error(error.message)
    url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
  }
  const updated = await updateCareer(career.id, { [slot]: url })
  const old = storagePath(career[slot])
  if (old) await supabase.storage.from(BUCKET).remove([old]) // best effort
  return updated
}
