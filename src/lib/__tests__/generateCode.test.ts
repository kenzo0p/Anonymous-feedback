import { describe, it, expect, vi } from "vitest";
import { generateCode } from "@/lib/generateCode";

describe("generateCode", () => {
  it("returns 6 digits without using Math.random", () => {
    const weak = vi.spyOn(Math, "random");
    for (let i = 0; i < 500; i++) expect(generateCode()).toMatch(/^[1-9]\d{5}$/);
    expect(weak).not.toHaveBeenCalled();
    weak.mockRestore();
  });
});
