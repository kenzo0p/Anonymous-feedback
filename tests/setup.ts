import { randomBytes } from "crypto";
import { assertLocalDb } from "../scripts/assert-local-db.mjs";

// A throwaway key for each run, so no secret is needed in the repo.
process.env.SURVEY_KEY_SECRET = randomBytes(32).toString("base64");

// The integration tests write and bulk-update data, so never let them reach a
// real database.
if (process.env.CI && !process.env.MONGODB_URI) {
  // Without a database those tests are skipped, and CI would stay green.
  throw new Error("CI must set MONGODB_URI, or the integration tests are skipped.");
}
if (process.env.MONGODB_URI) {
  assertLocalDb(process.env.MONGODB_URI, { requireTestName: true });
}
