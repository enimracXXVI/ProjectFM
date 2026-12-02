import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, use, useEffect, type ReactNode } from 'react'
import {
  DEFAULT_CONFIG,
  loadStoredConfig,
  mergeConfig,
  saveConfig,
  type AppConfig,
} from '../data/config'
import { useAuth } from './auth'

const ConfigContext = createContext<AppConfig>(DEFAULT_CONFIG)

/** Provides the user's settings (falls back to defaults while loading or offline). */
export function ConfigProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const query = useQuery({
    queryKey: ['settings'],
    queryFn: loadStoredConfig,
    enabled: !!session,
  })
  const config = query.data ? mergeConfig(query.data) : DEFAULT_CONFIG
  // Clubs placed by hand and leagues added by hand are gone: delete what is stored, once
  const qc = useQueryClient()
  const stored = query.data
  useEffect(() => {
    if (!stored) return
    const placed = Object.keys(stored.clubLeagues ?? {}).length > 0
    const comps = stored.competitions
    const handMade = comps ? Object.keys(comps).filter((id) => Number(id) < 0) : []
    if (!placed && !handMade.length) return
    ;(async () => {
      if (placed) await saveConfig('clubLeagues', {})
      if (comps && handMade.length)
        await saveConfig(
          'competitions',
          Object.fromEntries(Object.entries(comps).filter(([id]) => Number(id) >= 0)),
        )
      await qc.invalidateQueries({ queryKey: ['settings'] })
    })().catch(() => {})
  }, [stored, qc])
  return <ConfigContext value={config}>{children}</ConfigContext>
}

// eslint-disable-next-line react/only-export-components
export function useConfig(): AppConfig {
  return use(ConfigContext)
}
