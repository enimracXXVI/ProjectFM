/**
 * Whether an error is a passing server or network hiccup (Supabase answering 502/503/504, a
 * dropped connection), worth trying again, unlike a real refusal (wrong data, no permission).
 */
export function isTransient(e: unknown): boolean {
  if (!e || typeof e !== 'object') return false
  const x = e as { name?: string; message?: string; status?: unknown; statusCode?: unknown }
  if (x.name === 'AuthRetryableFetchError') return true
  const status = Number(x.status ?? x.statusCode)
  if ([408, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524].includes(status)) return true
  return /HTTP 5\d\d|Bad Gateway|Service Unavailable|Gateway Time-?out|Failed to fetch|NetworkError|Load failed|network connection was lost|fetch failed/i.test(
    x.message ?? '',
  )
}
