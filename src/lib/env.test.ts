import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

const base = {
  DATABASE_URL: "postgres://app:app@localhost:5432/app",
  BETTER_AUTH_SECRET: "x".repeat(32),
};

describe("parseEnv", () => {
  it("accepts the minimum configuration and fills defaults", () => {
    const env = parseEnv(base);
    expect(env.NEXT_PUBLIC_APP_URL).toBe("http://localhost:3000");
    expect(env.RESEND_API_KEY).toBeUndefined();
    expect(env.EMAIL_FROM).toContain("resend.dev");
  });

  it("rejects a short auth secret", () => {
    expect(() => parseEnv({ ...base, BETTER_AUTH_SECRET: "short" })).toThrow(
      /BETTER_AUTH_SECRET/,
    );
  });

  it("reads the optional Google keys", () => {
    const env = parseEnv({
      ...base,
      GOOGLE_CLIENT_ID: "id",
      GOOGLE_CLIENT_SECRET: "",
    });
    expect(env.GOOGLE_CLIENT_ID).toBe("id");
    expect(env.GOOGLE_CLIENT_SECRET).toBeUndefined();
  });

  it("treats empty optional values as missing", () => {
    expect(
      parseEnv({ ...base, RESEND_API_KEY: "" }).RESEND_API_KEY,
    ).toBeUndefined();
  });
});
