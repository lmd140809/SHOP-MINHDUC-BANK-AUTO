import "dotenv/config";
import fs from "node:fs/promises";
import { pool } from "./db.js";
try {
  const sql = await fs.readFile(new URL("../database/schema.sql", import.meta.url), "utf8");
  await pool.query(sql);
  console.log("Database initialized.");
} catch (e) { console.error(e); process.exitCode=1; }
finally { await pool.end(); }
