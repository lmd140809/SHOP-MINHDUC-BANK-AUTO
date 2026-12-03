import jwt from "jsonwebtoken";
import { pool } from "./db.js";

export async function requireAuth(req, res, next) {
  const token = req.headers.authorization?.startsWith("Bearer ")
    ? req.headers.authorization.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Vui lòng đăng nhập" });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const result = await pool.query("SELECT id,email,token_version,is_active FROM users WHERE id=$1", [Number(payload.sub)]);
    if (!result.rowCount || result.rows[0].is_active === false || Number(result.rows[0].token_version || 0) !== Number(payload.ver || 0)) {
      return res.status(401).json({ error: "Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại." });
    }
    req.user = { ...payload, email: result.rows[0].email };
    next();
  } catch (error) {
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError")
      return res.status(401).json({ error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn" });
    next(error);
  }
}
