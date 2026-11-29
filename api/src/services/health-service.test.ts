import { describe, expect, it } from 'vitest'
import { HealthService } from './health-service'

describe('HealthService', () => {
  it('passa quando o banco responde e propaga a falha quando não responde', async () => {
    await expect(new HealthService({ ping: async () => {} }).checkDatabase()).resolves.toBeUndefined()
    const down = new HealthService({
      ping: async () => {
        throw new Error('sem banco')
      },
    })
    await expect(down.checkDatabase()).rejects.toThrow('sem banco')
  })
})
