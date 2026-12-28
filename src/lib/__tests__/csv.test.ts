import { describe, expect, it } from "vitest";
import { csvResponse } from "@/lib/csv";

const cell = async (value: string) =>
  (await csvResponse([[value]], "x.csv").text()).replace(/^\uFEFF/, "");

describe("csvResponse", () => {
  it.each(["=1+1", "+1", "-1", "@SUM(A1)", "  =1+1", "\t=1+1", "＝1+1"])(
    "turns %j into plain text",
    async (value) => expect(await cell(value)).toBe(`'${value}`)
  );

  it("turns a formula after a line break into plain text", async () => {
    expect(await cell("\r=1+1")).toBe(`"'\r=1+1"`);
  });

  it.each(["Good = clear", "Well-paced", "me@example.com", "", "5"])(
    "leaves %j alone",
    async (value) => expect(await cell(value)).toBe(value)
  );

  it("quotes commas, quotes and line breaks", async () => {
    expect(await cell('a, "b"\nc')).toBe('"a, ""b""\nc"');
  });
});
