import { describe, expect, it } from "vitest";

import { signInSchema, signUpSchema } from "@/lib/mentee-profile";

const base = { name: "Andre", email: "andre@example.com", password: "rahasia123" };
const two = ["Fisika", "Kedokteran"];

describe("mentee sign-up form", () => {
  it("rejects fewer than 2 fields of interest", () => {
    expect(signUpSchema.safeParse({ ...base, interests: ["Fisika"] }).success).toBe(false);
  });

  it("accepts 2 fields of interest", () => {
    expect(signUpSchema.safeParse({ ...base, interests: two }).success).toBe(true);
  });

  it("requires a name and a valid email", () => {
    expect(signUpSchema.safeParse({ ...base, name: " ", interests: two }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...base, email: "andre", interests: two }).success).toBe(false);
  });

  it("requires a password of at least 8 characters", () => {
    expect(signUpSchema.safeParse({ ...base, password: "1234567", interests: two }).success).toBe(false);
  });
});

describe("mentee sign-in form", () => {
  it("needs only email and password", () => {
    expect(signInSchema.safeParse({ email: base.email, password: base.password }).success).toBe(true);
    expect(signInSchema.safeParse({ email: base.email, password: "" }).success).toBe(false);
  });
});
