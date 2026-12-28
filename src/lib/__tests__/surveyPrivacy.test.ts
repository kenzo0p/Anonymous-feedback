import { afterEach, describe, expect, it, vi } from "vitest";
import { shortLivedKey } from "@/lib/ratelimit";
import { checkStartupSecrets } from "@/lib/startupChecks";
import { randomWaitMs } from "@/lib/surveyClient";
import { getSurveyKeySecret } from "@/lib/surveyKeys";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("shortLivedKey", () => {
  const now = 1_800_000_000_000;

  it("hides the address and changes every 10 minutes", () => {
    const key = shortLivedKey("203.0.113.7", now);
    expect(key).not.toContain("203.0.113.7");
    expect(shortLivedKey("203.0.113.7", now + 1000)).toBe(key);
    expect(shortLivedKey("203.0.113.8", now)).not.toBe(key);
    expect(shortLivedKey("203.0.113.7", now + 600_000)).not.toBe(key);
  });
});

describe("randomWaitMs", () => {
  it("stays between 5 and 30 seconds and varies", () => {
    const waits = Array.from({ length: 500 }, randomWaitMs);
    expect(Math.min(...waits)).toBeGreaterThanOrEqual(5_000);
    expect(Math.max(...waits)).toBeLessThanOrEqual(30_000);
    expect(new Set(waits).size).toBeGreaterThan(100);
  });
});

describe("SURVEY_KEY_SECRET", () => {
  it.each(["", "short", Buffer.alloc(31).toString("base64")])(
    "refuses %j",
    (value) => {
      vi.stubEnv("SURVEY_KEY_SECRET", value);
      expect(() => getSurveyKeySecret()).toThrow(/SURVEY_KEY_SECRET/);
    }
  );

  it("stops a production server that has none, but not development", () => {
    const exit = vi
      .spyOn(process, "exit")
      .mockImplementation(() => undefined as never);
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("SURVEY_KEY_SECRET", "");
    vi.stubEnv("NEXTAUTH_SECRET", "test");
    vi.stubEnv("NODE_ENV", "development");
    checkStartupSecrets();
    expect(exit).not.toHaveBeenCalled();
    vi.stubEnv("NODE_ENV", "production");
    checkStartupSecrets();
    expect(exit).toHaveBeenCalledWith(1);
  });
});
