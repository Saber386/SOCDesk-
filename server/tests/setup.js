import "dotenv/config";

// Tests wipe tables, so refuse to run against anything but a *_test database.
const url = process.env.DATABASE_URL_TEST;
if (!url || !new URL(url).pathname.endsWith("_test")) {
  throw new Error("DATABASE_URL_TEST must point to a database ending in _test.");
}

process.env.DATABASE_URL = url;
process.env.NODE_ENV = "test";
