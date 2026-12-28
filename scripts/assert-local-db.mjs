/**
 * Stop destructive helpers (seed script, tests) from touching a real database.
 * Throws unless every host in the MongoDB URI is this machine. Error messages
 * never include the URI, because it may contain a password.
 */
export function assertLocalDb(uri, { requireTestName = false } = {}) {
  const match = /^mongodb:\/\/(?:[^@/]*@)?([^/?]+)(?:\/([^?]*))?/.exec(uri);
  const hosts = match ? match[1].split(",") : [];
  const isLocal =
    hosts.length > 0 &&
    hosts.every((h) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(h));
  if (!isLocal) {
    throw new Error("Refusing to run: MONGODB_URI is not a local database.");
  }
  if (requireTestName && !/test/i.test(match[2] ?? "")) {
    throw new Error(
      'Refusing to run: the test database name must contain "test".'
    );
  }
}
