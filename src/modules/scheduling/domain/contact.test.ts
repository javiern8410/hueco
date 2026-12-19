import { describe, expect, it } from "vitest";
import {
  MAX_TAG_LENGTH,
  MAX_TAGS,
  normalizeTags,
  parseContactDetails,
  parseTagList,
} from "./contact";

describe("tags", () => {
  it("trims, collapses spaces and drops empty and repeated tags", () => {
    expect(normalizeTags(["  Bono  10 ", "", "VIP", "vip", "Bono 10"])).toEqual(
      ["Bono 10", "VIP"],
    );
  });

  it("caps tag length and count", () => {
    expect(normalizeTags(["x".repeat(50)])[0]).toHaveLength(MAX_TAG_LENGTH);
    const many = Array.from({ length: 20 }, (_, i) => `t${i}`);
    expect(normalizeTags(many)).toHaveLength(MAX_TAGS);
  });

  it("reads a comma-separated list", () => {
    expect(parseTagList("Bono 10, Prefiere tardes,,")).toEqual([
      "Bono 10",
      "Prefiere tardes",
    ]);
  });
});

describe("parseContactDetails", () => {
  it("accepts a client with only a phone", () => {
    const result = parseContactDetails({
      name: " Carmen ",
      email: "",
      phone: "611 22 33 44",
      tags: "VIP",
    });
    expect(result).toEqual({
      ok: true,
      value: {
        name: "Carmen",
        email: null,
        phone: "611 22 33 44",
        tags: ["VIP"],
      },
    });
  });

  it("lowercases the email", () => {
    const result = parseContactDetails({
      name: "Ana",
      email: " Ana@Example.COM ",
      phone: "",
    });
    expect(result.ok && result.value.email).toBe("ana@example.com");
  });

  it("asks for an email or a phone", () => {
    expect(parseContactDetails({ name: "Ana", email: "", phone: "" })).toEqual({
      ok: false,
      fields: { email: "Escribe al menos el correo o el teléfono" },
    });
  });

  it("reports each invalid field", () => {
    const result = parseContactDetails({
      name: "A",
      email: "no-es-correo",
      phone: "llámame",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(Object.keys(result.fields).sort()).toEqual([
        "email",
        "name",
        "phone",
      ]);
    }
  });
});
