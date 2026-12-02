import "dotenv/config";
import fs from "node:fs/promises";
import { pool } from "./db.js";
import { catalog } from "./catalog.js";
try {
  const sql = await fs.readFile(new URL("../database/schema.sql", import.meta.url), "utf8");
  await pool.query(sql);
  for (const p of catalog) {
    await pool.query(`INSERT INTO products(id,name,description,image_url,category,price,downloads)
      VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(id) DO UPDATE SET
      name=EXCLUDED.name, description=EXCLUDED.description, image_url=EXCLUDED.image_url,
      category=EXCLUDED.category, price=EXCLUDED.price, active=TRUE, updated_at=NOW()`,
      [p.id,p.name,p.description,p.image_url,p.category,p.price,p.downloads]);
  }
  console.log("Database and product catalog initialized.");
} catch (e) { console.error(e); process.exitCode=1; }
finally { await pool.end(); }
