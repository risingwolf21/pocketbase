/** Edge function helpers: the deploy request body and reading a function's source back. */

/** Multipart body for POST /v1/projects/{ref}/functions/deploy with one source file as the entrypoint. */
export function deployForm({
  name,
  source,
  fileName = 'index.ts',
  verifyJwt,
}: {
  name: string
  source: string
  fileName?: string
  verifyJwt: boolean
}): FormData {
  const form = new FormData()
  form.append('metadata', JSON.stringify({ entrypoint_path: fileName, name, verify_jwt: verifyJwt }))
  form.append('file', new File([source], fileName, { type: 'application/typescript' }))
  return form
}

/** Why a function slug is not valid, or null when it is. Slugs end up in the function's URL. */
export function functionSlugError(slug: string): string | null {
  if (!slug) return 'Enter a name for the function.'
  if (!/^[A-Za-z]/.test(slug)) return 'Start with a letter.'
  if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(slug)) return 'Use only letters, numbers, - and _.'
  return null
}

export type SourceFile = { name: string; text: string }

export type FunctionBody =
  | { kind: 'files'; entrypoint: string | null; files: SourceFile[] }
  /** A compiled eszip bundle: the original files cannot be read from it in the browser. */
  | { kind: 'bundle' }

/**
 * Reads the response of GET /functions/{slug}/body. Asked with `Accept: multipart/form-data` the API
 * can send each source file as a part (plus a `metadata` part); older deployments come back as an
 * eszip bundle, which is binary.
 */
export async function readFunctionBody(response: Response): Promise<FunctionBody> {
  const type = response.headers.get('content-type') ?? ''

  if (type.startsWith('multipart/form-data')) {
    const form = await response.formData()
    let entrypoint: string | null = null
    const files: SourceFile[] = []
    for (const [field, value] of form.entries()) {
      if (typeof value === 'string') {
        if (field === 'metadata') entrypoint = entrypointFrom(value)
        continue
      }
      files.push({ name: value.name || field, text: await value.text() })
    }
    return { kind: 'files', entrypoint, files }
  }

  const bytes = new Uint8Array(await response.arrayBuffer())
  const text = asText(bytes)
  if (text === null) return { kind: 'bundle' }
  return { kind: 'files', entrypoint: null, files: [{ name: 'index.ts', text }] }
}

function entrypointFrom(json: string): string | null {
  try {
    const value = (JSON.parse(json) as { entrypoint_path?: unknown }).entrypoint_path
    return typeof value === 'string' ? value : null
  } catch {
    return null
  }
}

/** The bytes as UTF-8 text, or null when they look binary (an eszip, with or without Brotli). */
function asText(bytes: Uint8Array): string | null {
  const head = String.fromCharCode(...bytes.slice(0, 5))
  if (head.startsWith('EZBR') || head.startsWith('ESZIP')) return null
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return text.includes('\0') ? null : text
  } catch {
    return null
  }
}
