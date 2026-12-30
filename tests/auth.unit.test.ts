import { describe, expect, it } from "vitest";
import { assertRole, changePassword, changePin, homePathForRole, type SessionUser } from "@/lib/auth";
import {
  computeAuditHash,
  generateOneTimeCode,
  hashPassword,
  hashPin,
  sha256Hex,
  verifyPassword,
  verifyPin,
} from "@/lib/crypto";
import { isValidBdPhone, normalizePhone, toBanglaDigits, toEnglishDigits } from "@/lib/digits";
import {
  activateWorkerSchema,
  changePinSchema,
  loginSchema,
  registerEmployerSchema,
} from "@/lib/validation";
import type { PrismaClient } from "@prisma/client";

const makeUser = (overrides: Partial<SessionUser> = {}): SessionUser => ({
  id: "u1",
  name: "Test User",
  phone: "01712345678",
  role: "EMPLOYER",
  isDemo: false,
  hasPin: false,
  isPinLocked: false,
  pinLockedUntil: null,
  ...overrides,
});

describe("digits helpers", () => {
  it("converts Bangla digits to English and back", () => {
    expect(toEnglishDigits("০১৭১২৩৪৫৬৭৮")).toBe("01712345678");
    expect(toBanglaDigits("01712345678")).toBe("০১৭১২৩৪৫৬৭৮");
    expect(toBanglaDigits(600)).toBe("৬০০");
  });

  it("normalizes and validates BD mobile numbers", () => {
    expect(normalizePhone("+880 1712-345678")).toBe("01712345678");
    expect(normalizePhone("8801812345678")).toBe("01812345678");
    expect(normalizePhone("০১৯১২৩৪৫৬৭৮")).toBe("01912345678");
    expect(isValidBdPhone("01712345678")).toBe(true);
    expect(isValidBdPhone("01212345678")).toBe(false);
    expect(isValidBdPhone("0171234567")).toBe(false);
  });
});

describe("validation schemas", () => {
  it("accepts Bangla digits in phone and PIN inputs", () => {
    const reg = registerEmployerSchema.safeParse({
      name: "রহিম মিয়া",
      phone: "০১৭১২৩৪৫৬৭৮",
      password: "StrongPassword1",
    });
    expect(reg.success).toBe(true);
    if (reg.success) {
      expect(reg.data.phone).toBe("01712345678");
    }

    const pin = changePinSchema.safeParse({
      currentPassword: "StrongPassword1",
      newPin: "২৪৬৮",
    });
    expect(pin.success).toBe(true);
    if (pin.success) {
      expect(pin.data.newPin).toBe("2468");
    }
  });

  it("rejects short passwords and invalid phones", () => {
    expect(
      registerEmployerSchema.safeParse({
        name: "ক",
        phone: "01100000000",
        password: "short",
      }).success,
    ).toBe(false);

    expect(
      loginSchema.safeParse({
        phone: "12345",
        password: "password123",
      }).success,
    ).toBe(false);

    expect(
      activateWorkerSchema.safeParse({
        phone: "01712345678",
        code: "abc",
        password: "StrongPassword1",
        pin: "12",
      }).success,
    ).toBe(false);
  });
});

describe("crypto helpers", () => {
  it("hashes and verifies passwords and PINs", async () => {
    const pwHash = await hashPassword("MySecret#123");
    expect(pwHash).not.toBe("MySecret#123");
    expect(await verifyPassword("MySecret#123", pwHash)).toBe(true);
    expect(await verifyPassword("WrongPassword", pwHash)).toBe(false);

    const pinHash = await hashPin("4826");
    expect(pinHash).not.toBe("4826");
    expect(await verifyPin("4826", pinHash)).toBe(true);
    expect(await verifyPin("0000", pinHash)).toBe(false);
  });

  it("generates unambiguous one-time codes and deterministic audit hashes", () => {
    const code = generateOneTimeCode(8);
    expect(code).toHaveLength(8);
    expect(code).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/);

    const h1 = computeAuditHash({
      khataId: "k1",
      actorId: "u1",
      action: "TEST",
      entityType: "WorkDay",
      entityId: "w1",
      payloadJson: "{}",
      prevHash: null,
      createdAtIso: "2026-12-30T12:00:00.000Z",
    });
    const h2 = computeAuditHash({
      khataId: "k1",
      actorId: "u1",
      action: "TEST",
      entityType: "WorkDay",
      entityId: "w1",
      payloadJson: "{}",
      prevHash: h1,
      createdAtIso: "2026-12-30T12:00:01.000Z",
    });
    expect(h1).toHaveLength(64);
    expect(h2).toHaveLength(64);
    expect(h1).not.toBe(h2);
    expect(sha256Hex("abc")).toHaveLength(64);
  });
});

describe("role protection and demo restrictions", () => {
  it("routes each role to its own home area", () => {
    expect(homePathForRole("EMPLOYER")).toBe("/employer");
    expect(homePathForRole("WORKER")).toBe("/worker");
    expect(homePathForRole("ADMIN")).toBe("/admin");
  });

  it("blocks unauthenticated and unauthorized roles", () => {
    expect(() => assertRole(null, ["EMPLOYER"])).toThrowError(/লগইন/);
    expect(() => assertRole(makeUser({ role: "WORKER" }), ["EMPLOYER"])).toThrowError(/অনুমতি/);
    expect(() => assertRole(makeUser({ role: "EMPLOYER" }), ["ADMIN"])).toThrowError(/অনুমতি/);
    expect(assertRole(makeUser({ role: "ADMIN" }), ["ADMIN"]).role).toBe("ADMIN");
  });

  it("prevents demo users from changing password or PIN before touching the DB", async () => {
    const demoUser = makeUser({ isDemo: true });
    const unusedDb = {} as PrismaClient;

    await expect(
      changePassword(
        unusedDb,
        demoUser,
        { currentPassword: "DemoUser#2026", newPassword: "NewPassword#2026" },
        new Date(),
      ),
    ).rejects.toThrowError(/ডেমো/);

    await expect(
      changePin(
        unusedDb,
        demoUser,
        { currentPassword: "DemoUser#2026", newPin: "9999" },
        new Date(),
      ),
    ).rejects.toThrowError(/ডেমো/);
  });
});
