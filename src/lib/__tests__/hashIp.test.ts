import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { hashIp, getIpHashSecret } from "@/lib/hashIp";

describe("IP hash secret", () => {
  beforeEach(() => {
    vi.stubEnv("IP_HASH_SALT", "");
    vi.stubEnv("NEXTAUTH_SECRET", "");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("throws in production when no secret is set", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(() => getIpHashSecret()).toThrow(/IP_HASH_SALT/);
    expect(() => hashIp("203.0.113.5")).toThrow(/IP_HASH_SALT/);
  });

  it("treats a blank secret as missing", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("IP_HASH_SALT", "   ");
    expect(() => getIpHashSecret()).toThrow();
  });

  it("prefers IP_HASH_SALT, then NEXTAUTH_SECRET", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXTAUTH_SECRET", "auth");
    expect(getIpHashSecret()).toBe("auth");
    vi.stubEnv("IP_HASH_SALT", "salt");
    expect(getIpHashSecret()).toBe("salt");
  });

  it("still works without a secret in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(hashIp("203.0.113.5")).toMatch(/^[a-f0-9]{64}$/);
  });

  it("stops startup through the instrumentation hook", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    const { register } = await import("@/instrumentation");
    const exit = vi.spyOn(process, "exit").mockImplementation((() => {}) as never);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    await register();
    expect(exit).toHaveBeenCalledWith(1);
    expect(log.mock.calls[0][0]).toMatch(/IP_HASH_SALT/);

    exit.mockClear();
    vi.stubEnv("IP_HASH_SALT", "salt");
    await register();
    expect(exit).not.toHaveBeenCalled();
    exit.mockRestore();
    log.mockRestore();
  });
});
