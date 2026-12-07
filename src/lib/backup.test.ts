// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  BACKUP_FORMAT,
  backupFileName,
  moveImageUrl,
  readBackupFile,
  validateBackup,
  withoutOwner,
} from './backup'

const minimal = {
  format: BACKUP_FORMAT,
  version: 1,
  createdAt: '2026-12-07T10:00:00Z',
  career: { id: 'c1', name: 'Forza Viola', user_id: 'u1' },
  tables: { players: [{ id: 'p1', career_id: 'c1', user_id: 'u1' }] },
}

describe('backup', () => {
  it('accepts a backup and fills in missing tables, settings and files', () => {
    const b = validateBackup(minimal)
    expect(b.tables.players).toHaveLength(1)
    expect(b.tables.notes).toEqual([])
    expect(b.settings).toEqual([])
    expect(b.files).toEqual([])
  })

  it('refuses other files, newer versions and damaged tables', () => {
    expect(() => validateBackup({ hello: 1 })).toThrow('not a ProjectFM backup')
    expect(() => validateBackup(null)).toThrow('not a ProjectFM backup')
    expect(() => validateBackup({ ...minimal, version: 99 })).toThrow('newer version')
    expect(() => validateBackup({ ...minimal, career: {} })).toThrow('incomplete')
    expect(() => validateBackup({ ...minimal, tables: { notes: 'x' } })).toThrow('damaged (notes)')
  })

  it('drops the owner from rows, keeping everything else', () => {
    expect(withoutOwner([{ id: 'p1', user_id: 'u1', name: 'X' }])).toEqual([
      { id: 'p1', name: 'X' },
    ])
  })

  it('points image addresses at the restoring account', () => {
    const url = 'https://x.supabase.co/storage/v1/object/public/career-images/u1/c1/crest-1.png'
    expect(moveImageUrl(url, 'u1/c1', 'u2/c1')).toBe(
      'https://x.supabase.co/storage/v1/object/public/career-images/u2/c1/crest-1.png',
    )
    expect(moveImageUrl(null, 'u1/c1', 'u2/c1')).toBeNull()
  })

  it('names the file after the career and the date, without characters Windows refuses', () => {
    expect(backupFileName('Forza: Viola/2', new Date('2026-12-07T10:00:00Z'))).toBe(
      'ProjectFM backup - Forza  Viola 2 - 2026-12-07.json.gz',
    )
  })

  it('reads plain JSON and gzipped backups', async () => {
    const json = JSON.stringify(minimal)
    expect((await readBackupFile(new Blob([json]))).career.id).toBe('c1')
    const gz = await new Response(
      new Blob([json]).stream().pipeThrough(new CompressionStream('gzip')),
    ).blob()
    expect((await readBackupFile(gz)).career.name).toBe('Forza Viola')
    await expect(readBackupFile(new Blob(['nope']))).rejects.toThrow('could not be read')
  })
})
