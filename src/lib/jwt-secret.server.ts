export function getJwtSecret(): Uint8Array {
  const value = process.env.JWT_SECRET?.trim();
  const encoded = value ? new TextEncoder().encode(value) : null;

  if (!encoded || encoded.byteLength < 32) {
    throw new Error("JWT_SECRET precisa estar configurado com pelo menos 32 bytes.");
  }

  return encoded;
}
