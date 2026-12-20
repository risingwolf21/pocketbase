import { dehydrate, onlineManager } from '@tanstack/react-query'
import { afterEach, describe, expect, it } from 'vitest'
import { createQueryClient, dehydrateOptions } from './query'

afterEach(() => onlineManager.setOnline(true))

describe('query client', () => {
  it('fails a mutation started offline instead of queueing it for later', async () => {
    onlineManager.setOnline(false)
    const client = createQueryClient()
    const mutation = client.getMutationCache().build(client, {
      mutationFn: () => Promise.reject(new Error('offline')),
    })
    await expect(mutation.execute(undefined)).rejects.toThrow('offline')
    expect(mutation.state.isPaused).toBe(false)
  })

  it('never persists mutations, whose variables can hold secrets', () => {
    const client = createQueryClient()
    client.getMutationCache().build(client, { mutationKey: ['create'] }, { status: 'pending', isPaused: true, variables: { db_pass: 'secret' } } as never)
    const state = dehydrate(client, dehydrateOptions)
    expect(state.mutations).toHaveLength(0)
  })
})
