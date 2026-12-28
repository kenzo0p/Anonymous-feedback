import { randomBytes } from "crypto";
import { assertLocalDb } from "../scripts/assert-local-db.mjs";

// A throwaway key for each run, so no secret is needed in the repo.
process.env.SURVEY_KEY_SECRET = randomBytes(32).toString("base64");

// The integration tests write and bulk-update data, so never let them reach a
// real database.
if (process.env.MONGODB_URI) {
  assertLocalDb(process.env.MONGODB_URI, { requireTestName: true });
}
