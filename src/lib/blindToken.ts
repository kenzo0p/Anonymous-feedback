import { RSABSSA } from "@cloudflare/blindrsa-ts";

/**
 * The blind signature steps that are safe to run anywhere. The browser uses
 * this file; the private-key work is in surveyKeys.ts, on the server only.
 *
 * All the maths is done by @cloudflare/blindrsa-ts, following RFC 9474.
 */
export const suite = RSABSSA.SHA384.PSS.Randomized();

export const TOKEN_BYTES = 64; // 32 random bytes from the library + 32 from us
export const SIGNATURE_BYTES = 256; // RSA with a 2048-bit key

const ALGORITHM = { name: "RSA-PSS", hash: "SHA-384" };

/** A token before the server has signed it. All values are base64url text. */
export interface BlindedToken {
  token: string; // stays in this browser until the answers are sent
  blinded: string; // the only part the server sees while signing
  unblinder: string; // needed to remove the blinding afterwards
}

export function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function fromBase64Url(text: string): Uint8Array {
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function importPublicKey(publicKey: string): Promise<CryptoKey> {
  const spki = fromBase64Url(publicKey).slice().buffer;
  return crypto.subtle.importKey("spki", spki, ALGORITHM, true, ["verify"]);
}

/** Step 1: make a random token and hide it before the server sees it. */
export async function createBlindedToken(
  publicKey: string
): Promise<BlindedToken> {
  const key = await importPublicKey(publicKey);
  const token = suite.prepare(crypto.getRandomValues(new Uint8Array(32)));
  const { blindedMsg, inv } = await suite.blind(key, token);
  return {
    token: toBase64Url(token),
    blinded: toBase64Url(blindedMsg),
    unblinder: toBase64Url(inv),
  };
}

/**
 * Step 3: turn the server's signature on the hidden token into a signature on
 * the real one. The library throws if the result is not valid.
 */
export async function unblindSignature(
  publicKey: string,
  { token, unblinder }: BlindedToken,
  blindSignature: string
): Promise<string> {
  const signature = await suite.finalize(
    await importPublicKey(publicKey),
    fromBase64Url(token),
    fromBase64Url(blindSignature),
    fromBase64Url(unblinder)
  );
  return toBase64Url(signature);
}
