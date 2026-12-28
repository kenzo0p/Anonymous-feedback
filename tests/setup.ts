import { assertLocalDb } from "../scripts/assert-local-db.mjs";

// The integration tests write and bulk-update data, so never let them reach a
// real database.
if (process.env.MONGODB_URI) {
  assertLocalDb(process.env.MONGODB_URI, { requireTestName: true });
}
