import "dotenv/config";
import { pool } from "./db.js";
import { initializeDatabase } from "./schema.js";

try {
  await initializeDatabase();
} catch (e) {
  console.error("Database initialization failed:", e);
  process.exitCode = 1;
} finally {
  await pool.end();
}
