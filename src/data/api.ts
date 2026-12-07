/**
 * Everything the app reads from and writes to Supabase, by area. Pages import from here;
 * the code lives in src/data/queries/.
 */
export * from './queries/careers'
export { isMissingColumn, isMissingTable } from './queries/client'
export * from './queries/learned'
export * from './queries/players'
export * from './queries/saveImport'
export * from './queries/staff'
export * from './queries/tactics'
