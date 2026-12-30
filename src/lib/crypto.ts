import crypto from "node:crypto";
import bcrypt from "bcryptjs";

const PASSWORD_COST = 10;
const PIN_COST = 10;

// Unambiguous uppercase alphanumeric characters (no 0/O/1/I/L)
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, PASSWORD_COST);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function hashPin(pin: string): Promise<string> {
  return bcrypt.hash(pin, PIN_COST);
}

export async function verifyPin(pin: string, hash: string): Promise<boolean> {
  return bcrypt.compare(pin, hash);
}

export function sha256Hex(input: string): string {
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function generateOneTimeCode(length = 8): string {
  const bytes = crypto.randomBytes(length);
  let code = "";
  for (let i = 0; i < length; i += 1) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return code;
}

export function computeAuditHash(params: {
  khataId: string | null;
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  payloadJson: string;
  prevHash: string | null;
  createdAtIso: string;
}): string {
  const canonical = JSON.stringify({
    khataId: params.khataId,
    actorId: params.actorId,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    payloadJson: params.payloadJson,
    prevHash: params.prevHash ?? "GENESIS",
    createdAtIso: params.createdAtIso,
  });
  return sha256Hex(canonical);
}
