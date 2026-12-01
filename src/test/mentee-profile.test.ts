import { describe, expect, it } from "vitest";

import { menteeProfileSchema } from "@/lib/mentee-profile";

const base = { name: "Andre", email: "andre@example.com" };

describe("mentee data form", () => {
  it("rejects fewer than 2 fields of interest", () => {
    expect(menteeProfileSchema.safeParse({ ...base, interests: ["Fisika"] }).success).toBe(false);
  });

  it("accepts 2 fields of interest", () => {
    expect(
      menteeProfileSchema.safeParse({ ...base, interests: ["Fisika", "Kedokteran"] }).success,
    ).toBe(true);
  });

  it("requires a name and a valid email", () => {
    const interests = ["Fisika", "Kedokteran"];
    expect(menteeProfileSchema.safeParse({ name: " ", email: base.email, interests }).success).toBe(false);
    expect(menteeProfileSchema.safeParse({ name: "Andre", email: "andre", interests }).success).toBe(false);
  });
});
