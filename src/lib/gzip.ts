/** Gzipped JSON, as the app stores its files (world data, seasons, competitions, backups). */
export function gzipJson(data: unknown): Promise<Blob> {
  const json = new Blob([JSON.stringify(data)])
  return new Response(json.stream().pipeThrough(new CompressionStream('gzip'))).blob()
}

/** The text of a gzipped file. */
export function gunzipText(blob: Blob): Promise<string> {
  return new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text()
}
