import { supabase } from './supabase'

/** The bucket holding each career's files: world database, season stats, competitions… */
export const WORLD_BUCKET = 'world-data'

/** The signed-in user's id, from the session stored on this device (no network round trip, works offline). */
export async function userId(): Promise<string> {
  const { data } = await supabase.auth.getSession()
  const id = data.session?.user.id
  if (!id) throw new Error('Not signed in')
  return id
}

/** Where a career's files are kept: <user>/<career>, or a folder inside it. */
export async function careerFolder(careerId: string, sub?: string): Promise<string> {
  const dir = `${await userId()}/${careerId}`
  return sub ? `${dir}/${sub}` : dir
}
