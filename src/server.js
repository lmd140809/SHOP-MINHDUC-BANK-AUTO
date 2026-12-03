import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import path from "node:path";
import { fileURLToPath } from "node:url";
import authRoutes from "./routes/auth.js";
import walletRoutes from "./routes/wallet.js";
import webhookRoutes from "./routes/webhook.js";
import productRoutes from "./routes/products.js";
import adminRoutes from "./routes/admin.js";
import { initializeDatabase } from "./schema.js";
import { pool } from "./db.js";

const required = ["DATABASE_URL","JWT_SECRET","APIPAY_ACCESS_KEY","APIPAY_SECRET_KEY",
  "APIPAY_BANK_PUBLIC_ID","APIPAY_WEBHOOK_SECRET"];
for (const key of required) {
  if (!process.env[key]) { console.error(`Missing ${key} in .env`); process.exit(1); }
}
if (process.env.JWT_SECRET.length < 32) {
  console.error("JWT_SECRET must be at least 32 characters"); process.exit(1);
}

const app = express();
app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({
  origin: process.env.CORS_ORIGIN?.split(",") || false,
  methods: ["GET","POST","PATCH","DELETE"],
  allowedHeaders: ["Content-Type","Authorization"]
}));

// Raw body is required for ApiPay HMAC verification. Mount before express.json().
app.use("/webhooks", express.raw({ type: "*/*", limit: "256kb" }), webhookRoutes);
app.use(express.json({ limit: "32kb" }));
app.use("/api", rateLimit({ windowMs: 60_000, limit: 100, standardHeaders: true, legacyHeaders: false }));

app.get("/health", (_req,res)=>res.json({ok:true,service:"MINHDUC SHOP API"}));

// Host-aware SEO endpoints; PUBLIC_SITE_URL can pin the canonical production origin.
function publicOrigin(req) {
  return new URL(process.env.PUBLIC_SITE_URL || `${req.protocol}://${req.get("host")}`).origin;
}
app.get("/robots.txt", (req,res) => {
  const origin = publicOrigin(req);
  res.type("text/plain").send(`User-agent: *\nAllow: /\nDisallow: /admin.html\nDisallow: /api/\nDisallow: /webhooks/\nSitemap: ${origin}/sitemap.xml\n`);
});
app.get("/sitemap.xml", async (req,res,next) => {
  try {
    const origin = publicOrigin(req);
    const fixed = ["/", "/app.html", "/account.html", "/wallet.html"];
    const products = await pool.query("SELECT id,created_at FROM products WHERE active=TRUE AND price >= 1000 ORDER BY created_at DESC");
    const urls = [...fixed.map(path => ({ loc: `${origin}${path}` })), ...products.rows.map(p => ({ loc: `${origin}/detail.html?id=${encodeURIComponent(p.id)}`, lastmod: p.created_at }))];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(item => `<url><loc>${item.loc.replace(/&/g,"&amp;")}</loc>${item.lastmod ? `<lastmod>${new Date(item.lastmod).toISOString()}</lastmod>` : ""}</url>`).join("")}</urlset>`;
    res.type("application/xml").send(xml);
  } catch(error) { next(error); }
});

app.use("/api/auth", authRoutes);
app.use("/api/wallet", walletRoutes);
app.use("/api/products", productRoutes);
app.use("/api/admin", adminRoutes);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
// Keep server implementation and database schema out of the public static directory.
app.use(["/src", "/database"], (_req, res) => res.sendStatus(404));
app.get(["/schema.sql", "/docker-compose.yml", "/package.json", "/package-lock.json"], (_req, res) => res.sendStatus(404));
app.use(express.static(projectRoot, { dotfiles: "deny", index: false }));
app.get("/", (_req,res)=>res.sendFile(path.join(projectRoot,"index.html")));

app.use((err,_req,res,_next)=>{
  console.error(err.message);
  res.status(500).json({error:"Server error. Check server logs."});
});

const port = Number(process.env.PORT || 3000);

// Ensure PostgreSQL tables and paid product catalog exist before accepting traffic.
try {
  await initializeDatabase();
} catch (error) {
  console.error("Startup database initialization failed:", error);
  process.exit(1);
}

app.listen(port, ()=>console.log(`MINHDUC SHOP running on http://localhost:${port}`));
