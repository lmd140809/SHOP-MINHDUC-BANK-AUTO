import { Router } from "express";
import crypto from "node:crypto";
import { pool } from "../db.js";
import { requireAuth } from "../auth.js";
import { createPaymentRequest } from "../apipay.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const userId = Number(req.user.sub);
    const user = await pool.query("SELECT email,balance FROM users WHERE id=$1", [userId]);
    if (!user.rowCount) return res.status(404).json({ error: "Không tìm thấy tài khoản" });
    const deposits = await pool.query(
      `SELECT id,amount,content,status,created_at,paid_at
       FROM deposits WHERE user_id=$1 ORDER BY created_at DESC LIMIT 30`, [userId]
    );
    res.set("Cache-Control", "no-store");
    res.json({ email: user.rows[0].email, balance: user.rows[0].balance, deposits: deposits.rows });
  } catch (err) { next(err); }
});

router.post("/deposits", async (req, res, next) => {
  const amount = Number(req.body.amount);
  if (!Number.isSafeInteger(amount) || amount < 10000 || amount > 50000000)
    return res.status(400).json({ error: "Số tiền nạp từ 10.000 đến 50.000.000 VND" });

  const id = crypto.randomUUID();
  const content = `MD${id.replaceAll("-", "").slice(0, 18).toUpperCase()}`;
  const userId = Number(req.user.sub);

  try {
    await pool.query(
      "INSERT INTO deposits(id,user_id,amount,content) VALUES($1,$2,$3,$4)",
      [id, userId, amount, content]
    );

    let payment;
    try {
      payment = await createPaymentRequest({ amount, content });
    } catch (err) {
      await pool.query("UPDATE deposits SET status='FAILED' WHERE id=$1", [id]);
      throw err;
    }

    await pool.query(
      `UPDATE deposits SET apipay_public_id=$2,pay_url=$3,qr_url=$4 WHERE id=$1`,
      [id, payment.publicId, payment.payUrl, payment.qrUrl || null]
    );

    res.status(201).json({
      id, amount, content, status: "PENDING",
      payUrl: payment.payUrl, qrUrl: payment.qrUrl || null,
      bankCode: payment.bankCode || null,
      accountNumber: payment.accountNumber || null
    });
  } catch (err) { next(err); }
});

router.get("/deposits/:id", async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id,amount,content,status,created_at,paid_at
       FROM deposits WHERE id=$1 AND user_id=$2`,
      [req.params.id, Number(req.user.sub)]
    );
    if (!result.rowCount) return res.status(404).json({ error: "Không tìm thấy đơn nạp" });
    res.json({ deposit: result.rows[0] });
  } catch (err) { next(err); }
});

export default router;
