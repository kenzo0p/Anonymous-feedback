import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "crypto";
import {
  fromBase64Url,
  importPublicKey,
  suite,
  toBase64Url,
} from "@/lib/blindToken";

/**
 * The key that encrypts every survey's private key. There is no default, not
 * even in development: a public default would protect nothing.
 */
export function getSurveyKeySecret(): Buffer {
  const secret = Buffer.from(process.env.SURVEY_KEY_SECRET ?? "", "base64");
  if (secret.length !== 32) {
    throw new Error(
      "Set SURVEY_KEY_SECRET to 32 random bytes in base64 (openssl rand -base64 32)."
    );
  }
  return secret;
}

// AES-256-GCM also detects changes. Mixing in the survey id means a key copied
// into another survey's record will not decrypt there.
function encrypt(plain: Uint8Array, surveyId: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getSurveyKeySecret(), iv);
  cipher.setAAD(Buffer.from(surveyId));
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

function decrypt(stored: string, surveyId: string): Buffer {
  const data = Buffer.from(stored, "base64url");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    getSurveyKeySecret(),
    data.subarray(0, 12),
    { authTagLength: 16 }
  );
  decipher.setAAD(Buffer.from(surveyId));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]);
}

/** A new key pair for one survey, with the private half already encrypted. */
export async function createSurveyKeys(surveyId: string) {
  const pair = await suite.generateKey({
    modulusLength: 2048,
    publicExponent: Uint8Array.from([1, 0, 1]),
  });
  const spki = await crypto.subtle.exportKey("spki", pair.publicKey);
  const pkcs8 = await crypto.subtle.exportKey("pkcs8", pair.privateKey);
  return {
    publicKey: toBase64Url(new Uint8Array(spki)),
    encryptedPrivateKey: encrypt(new Uint8Array(pkcs8), surveyId),
  };
}

/**
 * RSA can only sign numbers from 1 to below the key's modulus. Check this
 * before using up someone's one signature.
 */
export async function canBeSigned(
  publicKey: string,
  blinded: string
): Promise<boolean> {
  const { n } = await crypto.subtle.exportKey(
    "jwk",
    await importPublicKey(publicKey)
  );
  const modulus = Buffer.from(n!, "base64url");
  const value = Buffer.from(blinded, "base64url");
  return (
    value.length === modulus.length &&
    value.some((byte) => byte !== 0) &&
    Buffer.compare(value, modulus) < 0
  );
}

/** Step 2. The same input always gives the same output, so a retry is safe. */
export async function signBlinded(
  surveyId: string,
  encryptedPrivateKey: string,
  blinded: string
): Promise<string> {
  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    new Uint8Array(decrypt(encryptedPrivateKey, surveyId)),
    { name: "RSA-PSS", hash: "SHA-384" },
    true,
    ["sign"]
  );
  return toBase64Url(await suite.blindSign(privateKey, fromBase64Url(blinded)));
}

/** Step 5: is this really our signature on this token? */
export async function verifyToken(
  publicKey: string,
  token: string,
  signature: string
): Promise<boolean> {
  return suite.verify(
    await importPublicKey(publicKey),
    fromBase64Url(signature),
    fromBase64Url(token)
  );
}

/** One-way hash of the decoded bytes, so one token has exactly one hash. */
export function hashToken(value: string): string {
  return createHash("sha256").update(fromBase64Url(value)).digest("base64url");
}
