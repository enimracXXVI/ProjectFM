import { clsx } from 'clsx'
import { useState } from 'react'
import { useConfig } from '../lib/config'
import { pictureUrl, type PictureKind } from '../lib/pictures'

/**
 * A crest, flag or competition logo from the picture database (Settings > Pictures). Nothing
 * when pictures are off or the database has none; `fallback` keeps the space then.
 */
export function Emblem({
  kind,
  id,
  className,
  title,
  fallback = false,
}: {
  kind: Exclude<PictureKind, 'face'>
  id: number | string | null | undefined
  className?: string
  title?: string
  /** Keep an empty box of the same size when there is no picture, so rows line up. */
  fallback?: boolean
}) {
  const { pictures } = useConfig()
  const url = pictureUrl(pictures, kind, id)
  const [failed, setFailed] = useState<string | null>(null)
  const size =
    className ??
    (kind === 'flag' ? 'h-3 w-[18px] rounded-[2px] object-cover' : 'size-5 object-contain')
  if (!url || failed === url)
    return fallback ? <span className={clsx('inline-block shrink-0', size)} aria-hidden /> : null
  return (
    <img
      src={url}
      alt=""
      title={title}
      loading="lazy"
      referrerPolicy="no-referrer"
      draggable={false}
      onError={() => setFailed(url)}
      className={clsx('shrink-0', size)}
    />
  )
}
