// No look-alike characters (0/O, 1/l/I) so it can be read off a phone screen.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'

/** A random database password. Letters and digits only, so it is safe in connection strings. */
export function generatePassword(length = 24): string {
  const bytes = new Uint32Array(length)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (n) => ALPHABET[n % ALPHABET.length]).join('')
}
