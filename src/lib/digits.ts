const BANGLA_DIGITS = "০১২৩৪৫৬৭৮৯";

export function toEnglishDigits(input: string): string {
  return input.replace(/[০-৯]/g, (ch) => String(BANGLA_DIGITS.indexOf(ch)));
}

export function toBanglaDigits(input: string | number): string {
  return String(input).replace(/[0-9]/g, (d) => BANGLA_DIGITS[Number(d)]);
}

export function normalizePhone(input: string): string {
  const digits = toEnglishDigits(input).replace(/[\s\-()]/g, "");
  if (digits.startsWith("+880")) {
    return "0" + digits.slice(4);
  }
  if (digits.startsWith("880") && digits.length === 13) {
    return "0" + digits.slice(3);
  }
  return digits;
}

export function isValidBdPhone(phone: string): boolean {
  return /^01[3-9]\d{8}$/.test(phone);
}
