import { describe, expect, it } from "vitest";

import { CV_MAX_BYTES, cvError, mentorFormSchema } from "@/lib/mentor-profile";

const form = {
  full_name: "Dr. Sari Wulandari",
  email: "sari@example.ac.id",
  phone: "0812-3456-789",
  institution: "Institut Teknologi Sepuluh Nopember",
};
const pdf = { name: "cv.pdf", type: "application/pdf", size: 1024 };

describe("mentor application form", () => {
  it("accepts a complete form and keeps only the digits of the phone number", () => {
    const parsed = mentorFormSchema.safeParse(form);
    expect(parsed.success && parsed.data.phone).toBe("08123456789");
  });

  it("requires full_name, email, phone and institution", () => {
    for (const key of ["full_name", "email", "phone", "institution"] as const) {
      expect(mentorFormSchema.safeParse({ ...form, [key]: " " }).success).toBe(false);
    }
  });

  it("rejects an invalid email or phone number", () => {
    expect(mentorFormSchema.safeParse({ ...form, email: "sari" }).success).toBe(false);
    expect(mentorFormSchema.safeParse({ ...form, phone: "telepon" }).success).toBe(false);
  });
});

describe("mentor CV upload", () => {
  it("requires a file", () => {
    expect(cvError(null)).not.toBeNull();
  });

  it("accepts only PDF", () => {
    expect(cvError(pdf)).toBeNull();
    expect(
      cvError({
        name: "cv.docx",
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        size: 1024,
      }),
    ).toBe("CV harus berformat PDF");
  });

  it("accepts up to 10 MB and rejects anything larger", () => {
    expect(CV_MAX_BYTES).toBe(10 * 1024 * 1024);
    expect(cvError({ ...pdf, size: CV_MAX_BYTES })).toBeNull();
    expect(cvError({ ...pdf, size: CV_MAX_BYTES + 1 })).toBe("Ukuran CV maksimal 10 MB");
  });
});
