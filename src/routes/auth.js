import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool } from "../db.js";
import { requireAuth } from "../auth.js";

const router = Router();
const logLogin = (req, userId, email, success) => pool.query(
  `INSERT INTO login_events(user_id,email,success,ip_address,user_agent)
   VALUES($1,$2,$3,$4,$5)`,
  [userId || null, email, success, req.ip || null, String(req.headers["user-agent"] || "").slice(0,500)]
).catch(err => console.error("Login audit error:", err.message));

router.post("/register", async (req, res, next) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email))
      return res.status(400).json({ error: "Email không hợp lệ" });
    if (password.length < 10 || password.length > 128)
      return res.status(400).json({ error: "Mật khẩu cần từ 10 đến 128 ký tự" });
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
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  try {
    const result = await pool.query(
      "SELECT id,email,password_hash,balance,token_version,is_active FROM users WHERE email=$1", [email]
    );
    const user = result.rows[0];
    if (!user || user.is_active === false || !(await bcrypt.compare(password, user.password_hash))) {
      await logLogin(req, user?.id, email || "(empty)", false);
      return res.status(401).json({ error: "Email hoặc mật khẩu không đúng" });
    }
    await logLogin(req, user.id, user.email, true);
    const token = jwt.sign(
      { sub: String(user.id), email: user.email, ver: Number(user.token_version || 0) },
      process.env.JWT_SECRET, { expiresIn: "12h" }
    );
    res.json({ token, user: { id: user.id, email: user.email, balance: user.balance } });
  } catch (err) { next(err); }
});

router.post("/change-password", requireAuth, async (req,res,next) => {
  try {
    const current = String(req.body.currentPassword || "");
    const nextPassword = String(req.body.newPassword || "");
    if (nextPassword.length < 10 || nextPassword.length > 128)
      return res.status(400).json({error:"Mật khẩu mới cần từ 10 đến 128 ký tự"});
    const r = await pool.query("SELECT password_hash FROM users WHERE id=$1",[Number(req.user.sub)]);
    if (!r.rowCount || !(await bcrypt.compare(current,r.rows[0].password_hash)))
      return res.status(400).json({error:"Mật khẩu hiện tại không chính xác"});
    const hash = await bcrypt.hash(nextPassword,12);
    await pool.query("UPDATE users SET password_hash=$1,token_version=token_version+1 WHERE id=$2",[hash,Number(req.user.sub)]);
    res.json({success:true,message:"Đổi mật khẩu thành công. Hãy đăng nhập lại trên các thiết bị."});
  } catch(err){next(err);}
});

export default router;
