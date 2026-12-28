import { describe, it, expect } from "vitest";
import { assertLocalDb } from "../../scripts/assert-local-db.mjs";

const test = { requireTestName: true };

describe("assertLocalDb", () => {
  it("accepts local databases", () => {
    expect(() => assertLocalDb("mongodb://127.0.0.1:27017/candor_test", test)).not.toThrow();
    expect(() => assertLocalDb("mongodb://u:p@localhost/whistr")).not.toThrow();
  });

  it.each([
    "mongodb+srv://u:p@cluster0.abc.mongodb.net/whistr_test",
    "mongodb://db.example.com:27017/whistr_test",
    "mongodb://localhost.example.com/whistr_test",
    "mongodb://localhost:27017,db.example.com:27017/whistr_test",
    "mongodb://localhost@db.example.com/whistr_test",
    "",
  ])("refuses %s", (uri) => {
    expect(() => assertLocalDb(uri, test)).toThrow(/not a local database/);
  });

  it("requires a test database name for tests", () => {
    expect(() => assertLocalDb("mongodb://localhost/whistr", test)).toThrow(/test/);
    expect(() => assertLocalDb("mongodb://localhost", test)).toThrow(/test/);
  });
});
