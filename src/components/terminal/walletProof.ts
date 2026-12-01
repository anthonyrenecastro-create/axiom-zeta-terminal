const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

export function decodePublicKey(address: string): Uint8Array<ArrayBuffer> {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) throw new Error('Invalid Solana public key.')
  let n = 0n
  for (const char of address) n = n * 58n + BigInt(alphabet.indexOf(char))
  const bytes: number[] = []
  while (n > 0n) { bytes.unshift(Number(n % 256n)); n /= 256n }
  for (const char of address) { if (char !== '1') break; bytes.unshift(0) }
  if (bytes.length !== 32) throw new Error('Solana public key must decode to 32 bytes.')
  return new Uint8Array(bytes)
}

export function ownershipMessage(origin: string, address: string, nonce: string, issuedAt: number) {
  decodePublicKey(address)
  return `${origin} requests a local Axiom Zeta wallet ownership proof.\n\nAddress: ${address}\nNonce: ${nonce}\nIssued: ${new Date(issuedAt).toISOString()}\nExpires: ${new Date(issuedAt + 300_000).toISOString()}\n\nScope: local ownership display only. No login, transaction, transfer, delegation, or spending permission.`
}

export async function verifyOwnership(address: string, message: Uint8Array<ArrayBuffer>, signature: Uint8Array<ArrayBuffer>) {
  if (signature.length !== 64) return false
  const key = await crypto.subtle.importKey('raw', decodePublicKey(address), { name: 'Ed25519' }, false, ['verify'])
  return crypto.subtle.verify('Ed25519', key, signature, message)
}
