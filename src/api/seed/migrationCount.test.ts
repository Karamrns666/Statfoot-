import { describe, expect, it } from 'vitest'
import { MIGRATION_COUNT } from './migrationCount'
import { MIGRATION_COUNT as REAL } from './migrations'

describe('nombre de migrations', () => {
  it('migrationCount.ts suit migrations.ts (à mettre à jour en ajoutant une migration)', () => expect(MIGRATION_COUNT).toBe(REAL))
})
