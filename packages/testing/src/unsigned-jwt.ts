export function encodeJwtPart(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

/** A token nobody signed, as Xcode's local StoreKit makes them. */
export function unsignedJwt(payload: unknown): string {
  return `${encodeJwtPart({ alg: "none" })}.${encodeJwtPart(payload)}.`;
}
