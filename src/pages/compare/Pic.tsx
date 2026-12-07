import { useState } from 'react'
import { Tooltip } from '../../components/Tooltip'
import { pictureUrl, type PictureKind } from '../../lib/pictures'
import { useConfig } from '../../lib/config'

/** A flag or crest with its name on hover, focus or tap; the name itself when there is no picture. */
export function Pic({
  kind,
  id,
  name,
}: {
  kind: PictureKind
  id: string | number | null | undefined
  name: string
}) {
  const { pictures } = useConfig()
  const url = pictureUrl(pictures, kind, id ?? null)
  const [failed, setFailed] = useState(false)
  if (!url || failed) return <>{name}</>
  return (
    <Tooltip text={name}>
      <button type="button" aria-label={name} className="inline-flex cursor-help">
        <img
          src={url}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setFailed(true)}
          className={kind === 'flag' ? 'h-3 w-auto rounded-[2px]' : 'size-4 object-contain'}
        />
      </button>
    </Tooltip>
  )
}
