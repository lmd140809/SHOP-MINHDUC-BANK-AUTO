import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool } from "../db.js";

const router = Router();

router.post("/register", async (req, res, next) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return res.status(400).json({ error: "Email không hợp lệ" });
    if (password.length < 10)
      return res.status(400).json({ error: "Mật khẩu cần ít nhất 10 ký tự" });
    const hash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      "INSERT INTO users(email,password_hash) VALUES($1,$2) RETURNING id,email,balance",
      [email, hash]
    );
    res.status(201).json({ user: result.rows[0] });
  } catch (err) {
    if (err.code === "23505") return res.status(409).json({ error: "Email đã được đăng ký" });
    next(err);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const result = await pool.query(
      "SELECT id,email,password_hash,balance FROM users WHERE email=$1", [email]
    );
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash)))
      return res.status(401).json({ error: "Email hoặc mật khẩu không đúng" });
    const token = jwt.sign(
      { sub: String(user.id), email: user.email },
      process.env.JWT_SECRET, { expiresIn: "12h" }
    );
    res.json({ token, user: { id: user.id, email: user.email, balance: user.balance } });
  } catch (err) { next(err); }
});

export default router;
