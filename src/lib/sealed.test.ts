import { describe, expect, it } from "vitest";
import { keyedHash, seal, unseal } from "./sealed";

describe("sealed data", () => {
  it("opens only with the same secret and unchanged text", () => {
    const sealed = seal("secret", "Ana Pérez");
    expect(sealed).not.toContain("Ana");
    expect(unseal("secret", sealed)).toBe("Ana Pérez");
    expect(seal("secret", "Ana Pérez")).not.toBe(sealed);
    expect(() => unseal("other", sealed)).toThrow();
    const [version, iv, tag, data] = sealed.split(".");
    const changed = `${data[0] === "A" ? "B" : "A"}${data.slice(1)}`;
    expect(() =>
      unseal("secret", [version, iv, tag, changed].join(".")),
    ).toThrow();
  });

  it("hashes with the secret", () => {
    expect(keyedHash("a", "1.2.3.4")).toBe(keyedHash("a", "1.2.3.4"));
    expect(keyedHash("a", "1.2.3.4")).not.toBe(keyedHash("b", "1.2.3.4"));
  });
});
