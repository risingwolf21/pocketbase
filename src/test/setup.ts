import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { server } from './msw'

// Vitest cannot read the bytes of jsdom 31's Blob, File and FormData, so a request with one as its body
// fails. Browsers have a single implementation, so tests use Node's (the same one fetch uses).
{
  const NodeFormData = (await new Response(new URLSearchParams('a=1')).formData()).constructor
  const { Blob: NodeBlob, File: NodeFile } = await import('node:buffer')
  for (const [name, value] of Object.entries({ FormData: NodeFormData, Blob: NodeBlob, File: NodeFile })) {
    Object.defineProperty(globalThis, name, { value, writable: true, configurable: true })
  }
}

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  server.resetHandlers()
  cleanup()
  globalThis.localStorage?.clear()
})
afterAll(() => server.close())
