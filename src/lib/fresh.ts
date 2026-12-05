/**
 * Options for a storage download that always gets the file as it is now: a new URL each time
 * (Supabase's CDN can keep serving the copy from before an upload) and no browser cache.
 */
export const fresh = () =>
  [{ cacheNonce: String(Date.now()) }, { cache: 'no-store' as RequestCache }] as const
