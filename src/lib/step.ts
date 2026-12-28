/**
 * Runs one step of a longer job; an error says which step failed ("Saving players failed:
 * …"). The error itself is kept (its kind and status still tell a Supabase hiccup apart).
 */
export async function step<T>(name: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (e) {
    if (e instanceof Error && !e.message.includes(' failed: '))
      e.message = `${name} failed: ${e.message}`
    throw e
  }
}
