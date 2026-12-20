import { describe, expect, it } from 'vitest'
import { deployForm, functionSlugError, readFunctionBody } from './functions'

describe('deployForm', () => {
  it('builds the multipart body the deploy endpoint expects for a single file', async () => {
    const form = deployForm({ name: 'Hello', source: "Deno.serve(() => new Response('hi'))", verifyJwt: false })

    expect(JSON.parse(form.get('metadata') as string)).toEqual({
      entrypoint_path: 'index.ts',
      name: 'Hello',
      verify_jwt: false,
    })
    const file = form.get('file') as File
    expect(file.name).toBe('index.ts')
    expect(await file.text()).toBe("Deno.serve(() => new Response('hi'))")
    expect([...form.keys()]).toEqual(['metadata', 'file'])
  })

  it('keeps the uploaded file name and uses it as the entrypoint', () => {
    const form = deployForm({ name: 'x', source: 'export {}', fileName: 'main.js', verifyJwt: true })
    expect(JSON.parse(form.get('metadata') as string).entrypoint_path).toBe('main.js')
    expect((form.get('file') as File).name).toBe('main.js')
  })
})

describe('functionSlugError', () => {
  it.each(['hello', 'hello-world', 'send_email', 'a1'])('accepts %s', (slug) => {
    expect(functionSlugError(slug)).toBeNull()
  })

  it.each([
    ['', /enter/i],
    ['1abc', /start with a letter/i],
    ['has space', /letters, numbers/i],
    ['a/b', /letters, numbers/i],
  ])('rejects %j', (slug, message) => {
    expect(functionSlugError(slug)).toMatch(message)
  })
})

describe('readFunctionBody', () => {
  it('reads the source files of a multipart body', async () => {
    const boundary = 'b0undary'
    const part = (headers: string, content: string) => `--${boundary}\r\n${headers}\r\n\r\n${content}\r\n`
    const raw =
      part('Content-Disposition: form-data; name="metadata"', JSON.stringify({ entrypoint_path: 'source/index.ts' })) +
      part('Content-Disposition: form-data; name="file"; filename="source/index.ts"', 'import { x } from "./x.ts"') +
      part('Content-Disposition: form-data; name="file"; filename="source/x.ts"', 'export const x = 1') +
      `--${boundary}--\r\n`
    const body = await readFunctionBody(
      new Response(raw, { headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } }),
    )

    expect(body).toEqual({
      kind: 'files',
      entrypoint: 'source/index.ts',
      files: [
        { name: 'source/index.ts', text: 'import { x } from "./x.ts"' },
        { name: 'source/x.ts', text: 'export const x = 1' },
      ],
    })
  })

  it('reads a plain text body as one file', async () => {
    const body = await readFunctionBody(
      new Response('Deno.serve(() => new Response("hi"))', { headers: { 'content-type': 'text/plain' } }),
    )
    expect(body).toEqual({ kind: 'files', entrypoint: null, files: [{ name: 'index.ts', text: 'Deno.serve(() => new Response("hi"))' }] })
  })

  it('recognises a bundled eszip that cannot be shown', async () => {
    const bytes = new Uint8Array([0x45, 0x5a, 0x42, 0x52, 0x00, 0xff, 0x10])
    const body = await readFunctionBody(new Response(bytes, { headers: { 'content-type': 'application/octet-stream' } }))
    expect(body).toEqual({ kind: 'bundle' })
  })
})
