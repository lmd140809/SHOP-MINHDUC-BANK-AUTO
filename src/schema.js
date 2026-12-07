import fs from "node:fs/promises";
import { pool } from "./db.js";
import { catalog } from "./catalog.js";

export async function initializeDatabase() {
  const sql = await fs.readFile(new URL("../database/schema.sql", import.meta.url), "utf8");
  await pool.query(sql);

  for (const p of catalog) {
    await pool.query(
      `INSERT INTO products (id,name,description,price,category,image_url,file_url,active,downloads)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (id) DO UPDATE SET
         name=EXCLUDED.name,
         description=EXCLUDED.description,
         price=EXCLUDED.price,
         category=EXCLUDED.category,
         image_url=EXCLUDED.image_url,
         file_url=EXCLUDED.file_url,
         active=EXCLUDED.active,
         downloads=GREATEST(products.downloads, EXCLUDED.downloads)
       WHERE products.id IN (1,2,3,4,5,6,11,12,13,14)`,
      [p.id,p.name,p.description,p.price,p.category,p.image_url,p.fileUrl,p.active !== false,p.downloads||0]
    );
  }

  // Hide the two discontinued GONEX SUPERMAX listings without deleting purchase history.
  await pool.query("UPDATE products SET active=FALSE WHERE id IN (9,10) OR LOWER(name) LIKE 'gonex supermax%'");

  await pool.query(
    "SELECT setval(pg_get_serial_sequence('products','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM products),1))"
  );
  console.log("Database schema ready; product catalog synchronized.");
}
