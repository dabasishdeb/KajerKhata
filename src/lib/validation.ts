import { z } from "zod";
import { isValidBdPhone, normalizePhone, toEnglishDigits } from "./digits";

export const phoneSchema = z
  .string()
  .trim()
  .transform(normalizePhone)
  .refine(isValidBdPhone, {
    message: "সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।",
  });

export const passwordSchema = z
  .string()
  .min(8, "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।")
  .max(128, "পাসওয়ার্ড খুব বড়।");

export const pinSchema = z
  .string()
  .trim()
  .transform(toEnglishDigits)
  .refine((val) => /^\d{4,6}$/.test(val), {
    message: "PIN অবশ্যই ৪ থেকে ৬ সংখ্যার হতে হবে।",
  });

export const registerEmployerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "নাম কমপক্ষে ২ অক্ষরের হতে হবে।")
    .max(80, "নাম খুব বড়।"),
  phone: phoneSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(1, "পাসওয়ার্ড দিন।").max(128),
});

export const activateWorkerSchema = z.object({
  phone: phoneSchema,
  code: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase().replace(/\s+/g, ""))
    .refine((v) => v.length >= 6 && v.length <= 16, {
      message: "সঠিক অ্যাক্টিভেশন কোড দিন।",
    }),
  password: passwordSchema,
  pin: pinSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "বর্তমান পাসওয়ার্ড দিন।").max(128),
  newPassword: passwordSchema,
});

export const changePinSchema = z.object({
  currentPassword: z.string().min(1, "বর্তমান পাসওয়ার্ড দিন।").max(128),
  newPin: pinSchema,
});
