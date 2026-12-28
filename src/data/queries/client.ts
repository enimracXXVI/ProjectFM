/** The data of a Supabase reply, or an error with all the database says (details, hint, code). */
export function check<T>(res: {
  data: T | null
  error: { message: string; details?: string | null; hint?: string | null; code?: string } | null
}): T {
  const e = res.error
  if (e) {
    const more = [e.details, e.hint && `Hint: ${e.hint}`, e.code && `code ${e.code}`].filter(
      Boolean,
    )
    throw new Error(more.length ? `${e.message} (${more.join(' · ')})` : e.message)
  }
  return res.data as T
}

/** True when the staff table has no team / job_code / extra columns yet (migration 0007). */
export const isMissingColumn = (e: unknown) =>
  e instanceof Error && /column|schema cache/i.test(e.message)

/** True when the tactics / match log tables are not in Supabase yet. */
export const isMissingTable = (e: unknown) =>
  e instanceof Error && /(relation|table).*(does not exist|not find|schema cache)/i.test(e.message)
