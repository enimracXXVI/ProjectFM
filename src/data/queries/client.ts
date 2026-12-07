export function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

/** True when the staff table has no team / job_code / extra columns yet (migration 0007). */
export const isMissingColumn = (e: unknown) =>
  e instanceof Error && /column|schema cache/i.test(e.message)

/** True when the tactics / match log tables are not in Supabase yet. */
export const isMissingTable = (e: unknown) =>
  e instanceof Error && /(relation|table).*(does not exist|not find|schema cache)/i.test(e.message)
