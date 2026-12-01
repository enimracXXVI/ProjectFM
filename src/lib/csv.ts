/** CSV for Excel: separator and decimal mark from Settings > CSV export, UTF-8 with a BOM. */
export interface CsvSettings {
  /** Between fields: ";" for Excel set to Italian, German…; "," for English. */
  separator: string
  /** Decimal mark in numbers: "," or ".". */
  decimal: string
}

export const DEFAULT_CSV: CsvSettings = { separator: ';', decimal: ',' }

type Cell = string | number | null | undefined

export function toCsv(header: string[], rows: Cell[][], opts: CsvSettings): string {
  const cell = (v: Cell): string => {
    if (v === null || v === undefined) return ''
    const text =
      typeof v === 'number'
        ? (Number.isInteger(v) ? String(v) : v.toFixed(2)).replace('.', opts.decimal)
        : v
    return /["\n\r]/.test(text) || text.includes(opts.separator)
      ? `"${text.replace(/"/g, '""')}"`
      : text
  }
  return [header, ...rows].map((r) => r.map(cell).join(opts.separator)).join('\r\n')
}

/** Saves the text as a file. */
export function downloadCsv(name: string, text: string): void {
  const blob = new Blob(['﻿', text], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
