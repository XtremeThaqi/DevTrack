import { afterEach, describe, expect, it } from "vitest";
import { demoAccount, isDemoEmail, isSofraImportEnabled } from "./demo";

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

describe("demo account settings", () => {
  it("is unavailable unless both server-side values are set", () => {
    delete process.env.DEVTRACK_DEMO_EMAIL;
    delete process.env.DEVTRACK_DEMO_PASSWORD;
    expect(demoAccount()).toBeNull();
    process.env.DEVTRACK_DEMO_EMAIL = "demo@devtrack.example";
    expect(demoAccount()).toBeNull();
    process.env.DEVTRACK_DEMO_PASSWORD = "public-demo-password";
    expect(demoAccount()).toEqual({ email: "demo@devtrack.example", password: "public-demo-password" });
  });

  it("recognises the demo address regardless of case and spacing", () => {
    process.env.DEVTRACK_DEMO_EMAIL = "demo@devtrack.example";
    expect(isDemoEmail(" Demo@DevTrack.example ")).toBe(true);
    expect(isDemoEmail("someone@devtrack.example")).toBe(false);
    expect(isDemoEmail(undefined)).toBe(false);
    delete process.env.DEVTRACK_DEMO_EMAIL;
    expect(isDemoEmail("demo@devtrack.example")).toBe(false);
  });

  it("offers the Sofra import only when explicitly enabled", () => {
    delete process.env.DEVTRACK_SOFRA_IMPORT;
    expect(isSofraImportEnabled()).toBe(false);
    process.env.DEVTRACK_SOFRA_IMPORT = "true";
    expect(isSofraImportEnabled()).toBe(false);
    process.env.DEVTRACK_SOFRA_IMPORT = "enabled";
    expect(isSofraImportEnabled()).toBe(true);
  });
});
