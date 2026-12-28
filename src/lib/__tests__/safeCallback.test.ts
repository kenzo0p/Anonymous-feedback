import { describe, it, expect } from "vitest";
import { safeCallback } from "@/lib/safeCallback";

describe("safeCallback", () => {
  it("keeps paths on this site", () => {
    expect(safeCallback("/s/abc?x=1")).toBe("/s/abc?x=1");
  });

  it.each([
    null,
    "",
    "s/abc",
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "javascript:alert(1)",
  ])("sends %j to the dashboard", (value) => {
    expect(safeCallback(value)).toBe("/dashboard");
  });
});
