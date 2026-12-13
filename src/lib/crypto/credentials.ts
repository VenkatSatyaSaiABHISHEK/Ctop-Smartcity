import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

export interface EncryptedPayload {
  ciphertext: string;
  iv: string;
  authTag: string;
  keyVersion: number;
  maskedHint: string;
}

function getMasterKey(): Buffer {
  const hexKey = process.env.CREDENTIAL_ENCRYPTION_KEY;
  if (!hexKey || !/^[0-9a-fA-F]{64}$/.test(hexKey)) {
    throw new Error(
      "CREDENTIAL_ENCRYPTION_KEY must be a 64-character hex string (32 bytes) in server environment."
    );
  }
  return Buffer.from(hexKey, "hex");
}

/**
 * Produces a safe masked representation of a secret (e.g. "••••••••A1B2")
 * without exposing the secret itself.
 */
export function maskSecret(plaintext: string): string {
  const trimmed = plaintext.trim();
  if (trimmed.length <= 4) {
    return "••••••••";
  }
  return `••••••••${trimmed.slice(-4)}`;
}

/**
 * Encrypts an API credential using AES-256-GCM with a random 96-bit nonce.
 * Server-only: never import this module in Client Components.
 */
export function encryptCredential(plaintext: string, keyVersion = 1): EncryptedPayload {
  if (!plaintext || typeof plaintext !== "string") {
    throw new Error("Cannot encrypt empty credential.");
  }

  const key = getMasterKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
    keyVersion,
    maskedHint: maskSecret(plaintext),
  };
}

/**
 * Decrypts an AES-256-GCM encrypted API credential.
 * Server-only: callers must enforce RBAC and write an audit log entry.
 */
export function decryptCredential(
  ciphertextB64: string,
  ivB64: string,
  authTagB64: string
): string {
  const key = getMasterKey();
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(authTagB64, "base64");
  const ciphertext = Buffer.from(ciphertextB64, "base64");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString("utf8");
}
