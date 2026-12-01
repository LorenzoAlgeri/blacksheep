import { describe, it, expect } from "vitest";
import { normalizePhone, normalizeInstagramHandle } from "./contact-fields";

describe("normalizePhone", () => {
  it("normalizes an Italian mobile without prefix to E.164", () => {
    expect(normalizePhone("333 123 4567")).toBe("+393331234567");
  });

  it("keeps an explicit +39 prefix and strips separators", () => {
    expect(normalizePhone("+39 333-123.4567")).toBe("+393331234567");
  });

  it("converts a leading 00 international prefix to +", () => {
    expect(normalizePhone("0039 3331234567")).toBe("+393331234567");
  });

  it("preserves the leading zero of an Italian landline", () => {
    expect(normalizePhone("02 1234567")).toBe("+39021234567");
  });

  it("keeps a non-Italian international number as given", () => {
    expect(normalizePhone("+44 7700 900123")).toBe("+447700900123");
  });

  it("strips parentheses used in landline formatting", () => {
    expect(normalizePhone("(02) 1234 567")).toBe("+39021234567");
  });

  it("rejects a number with too few digits", () => {
    expect(normalizePhone("12345")).toBeNull();
  });

  it("rejects a number with more than 15 digits", () => {
    expect(normalizePhone("+3912345678901234567")).toBeNull();
  });

  it("rejects letters", () => {
    expect(normalizePhone("chiamami")).toBeNull();
  });

  it("rejects an empty string", () => {
    expect(normalizePhone("")).toBeNull();
  });

  it("rejects a plus sign in the middle", () => {
    expect(normalizePhone("333+1234567")).toBeNull();
  });
});

describe("normalizeInstagramHandle", () => {
  it("strips a leading @", () => {
    expect(normalizeInstagramHandle("@lorenzo.algerii")).toBe("lorenzo.algerii");
  });

  it("extracts the handle from a profile URL", () => {
    expect(normalizeInstagramHandle("https://instagram.com/lorenzo.algerii")).toBe(
      "lorenzo.algerii",
    );
  });

  it("extracts the handle from a www URL with trailing slash", () => {
    expect(normalizeInstagramHandle("https://www.instagram.com/blacksheep.community_/")).toBe(
      "blacksheep.community_",
    );
  });

  it("drops share query parameters from a pasted URL", () => {
    expect(normalizeInstagramHandle("instagram.com/foo?igsh=abc123")).toBe("foo");
  });

  it("lowercases the handle", () => {
    expect(normalizeInstagramHandle("Lorenzo_Algeri")).toBe("lorenzo_algeri");
  });

  it("rejects a handle with spaces", () => {
    expect(normalizeInstagramHandle("non valido")).toBeNull();
  });

  it("rejects a handle longer than 30 characters", () => {
    expect(normalizeInstagramHandle("a".repeat(31))).toBeNull();
  });

  it("rejects an empty string", () => {
    expect(normalizeInstagramHandle("")).toBeNull();
  });

  it("rejects a bare @", () => {
    expect(normalizeInstagramHandle("@")).toBeNull();
  });
});
