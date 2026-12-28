import { describe, expect, it } from "vitest";
import { namesFromEmails, redact } from "@/lib/redact";

const names = namesFromEmails(["asha.rao21@college.edu", "JOSÉ@x.com"]);

describe("namesFromEmails", () => {
  it("finds likely names and skips short or common words", () => {
    expect(names).toEqual(["asha", "rao", "josé"]);
    expect(namesFromEmails(["student@x.com", "info@x.com", "b@x.com"])).toEqual([]);
  });
});

describe("redact", () => {
  it.each([
    ["Write to me@example.com please", "Write to [email removed] please"],
    ["Mail ｍｅ＠example.com", "Mail [email removed]"], // look-alike letters
    ["Call +91 98765 43210 now", "Call [number removed] now"],
    ["Call (020) 7946-0958", "Call [number removed]"],
    ["See https://evil.test/x?y=1 ok", "See [link removed] ok"],
    ["Asha talks too fast", "[name removed] talks too fast"],
    ["ASHA's notes", "[name removed]'s notes"],
    ["As\u200Bha was late", "[name removed] was late"], // hidden character
    ["José helped", "[name removed] helped"],
    ["Dr. Mehta Singh is great", "[name removed] is great"],
    ["Prof Iyer is great", "[name removed] is great"],
  ])("cleans %j", (text, expected) => {
    expect(redact(text, names)).toBe(expected);
  });

  it.each([
    "Rated 4 out of 5 in week 12",
    "Room 101, 9:00 to 10:30",
    "The Ashanti chapter was good", // contains "asha" inside a word
    "More examples, please.",
  ])("leaves %j alone", (text) => {
    expect(redact(text, names)).toBe(text);
  });

  it("is not perfect: an unknown name without a title stays", () => {
    expect(redact("Vikram was unfair", names)).toBe("Vikram was unfair");
  });
});
