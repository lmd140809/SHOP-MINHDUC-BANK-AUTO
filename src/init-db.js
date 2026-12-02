import "dotenv/config";
import fs from "node:fs/promises";
import { pool } from "./db.js";
import { catalog } from "./catalog.js";
try {
  const sql = await fs.readFile(new URL("../database/schema.sql", import.meta.url), "utf8");
  await pool.query(sql);
  for (const p of catalog) {
    await pool.query(
      `INSERT INTO products (id,name,description,price,category,image_url,file_url,active,downloads)
       VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE,$8)
       ON CONFLICT (id) DO UPDATE SET
         name=EXCLUDED.name, description=EXCLUDED.description,
         price=EXCLUDED.price, category=EXCLUDED.category,
         image_url=EXCLUDED.image_url, file_url=EXCLUDED.file_url, active=TRUE`,
      [p.id,p.name,p.description,p.price,p.category,p.image_url,p.fileUrl,p.downloads||0]
    );
  }
  await pool.query("SELECT setval(pg_get_serial_sequence('products','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM products),1))");
  console.log("Database initialized and product catalog synchronized.");
} catch (e) { console.error(e); process.exitCode=1; }
finally { await pool.end(); }
