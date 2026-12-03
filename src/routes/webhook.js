
import { Router } from "express";
import { pool } from "../db.js";
import { verifyWebhookSignature } from "../apipay.js";

const router = Router();

router.post("/apipay", async (req, res) => {
  if (!verifyWebhookSignature(
    req.body,
    req.headers["apipay-signature"],
    process.env.APIPAY_WEBHOOK_SECRET
  )) {
    return res.status(401).json({ error: "Invalid webhook signature" });
  }

  let event;
  try {
    event = JSON.parse(req.body.toString("utf8"));
  } catch {
    return res.status(400).json({ error: "Invalid JSON" });
  }

  if (event.sandbox === true) {
    return res.status(200).json({ received: true, ignored: "sandbox" });
  }

  const data = event.data || {};
  const transaction = data.transaction || data;
  const paymentRequest = data.paymentRequest || {};

  const supportedEvent =
    event.event === "payment_request.completed" ||
    event.event === "transaction.in";

  if (!supportedEvent || transaction.type !== "IN") {
    return res.status(200).json({
      received: true,
      ignored: "unsupported event"
    });
  }

  if (
    event.event === "payment_request.completed" &&
    paymentRequest.status !== "COMPLETED"
  ) {
    return res.status(200).json({
      received: true,
      ignored: "payment not completed"
    });
  }

  const transactionId = String(transaction.transactionId || "");
  const content = String(
    paymentRequest.content || transaction.content || ""
  ).trim();
  const amount = Number(paymentRequest.amount ?? transaction.amount);
  const bankId = String(transaction.bankAccountPublicId || "");

  if (
    !transactionId ||
    !content ||
    !Number.isSafeInteger(amount) ||
    amount <= 0
  ) {
    return res.status(400).json({ error: "Invalid transaction fields" });
  }

  if (bankId !== process.env.APIPAY_BANK_PUBLIC_ID) {
    return res.status(400).json({ error: "Unexpected bank account" });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const found = await client.query(
      `SELECT id, user_id, amount, status
       FROM deposits
       WHERE content = $1
       FOR UPDATE`,
      [content]
    );

    if (!found.rowCount) {
      await client.query("ROLLBACK");
      return res.status(200).json({
        received: true,
        ignored: "no matching deposit"
      });
    }

    const deposit = found.rows[0];

    // Do not credit a late payment notification for a FAILED or EXPIRED deposit.
    if (deposit.status !== "PENDING") {
      await client.query("ROLLBACK");
      return res.status(200).json({ received: true, ignored: "deposit is not pending" });
    }

    if (Number(deposit.amount) !== amount) {
      await client.query("ROLLBACK");
      return res.status(200).json({
        received: true,
        ignored: "amount mismatch"
      });
    }

    const inserted = await client.query(
      `INSERT INTO wallet_ledger
       (user_id, deposit_id, transaction_id, amount)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT DO NOTHING
       RETURNING id`,
      [deposit.user_id, deposit.id, transactionId, amount]
    );

    if (!inserted.rowCount) {
      await client.query("ROLLBACK");
      return res.status(200).json({
        received: true,
        duplicate: true
      });
    }

    await client.query(
      "UPDATE users SET balance = balance + $1 WHERE id = $2",
      [amount, deposit.user_id]
    );

    await client.query(
      `UPDATE deposits
       SET status = 'PAID',
           transaction_id = $2,
           reference_code = $3,
           paid_at = NOW()
       WHERE id = $1`,
      [deposit.id, transactionId, String(transaction.referenceCode || "")]
    );

    await client.query("COMMIT");

    return res.status(200).json({
      received: true,
      credited: true
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("ApiPay webhook error:", err.message);
    return res.status(500).json({
      error: "Webhook processing failed"
    });
  } finally {
    client.release();
  }
});

export default router;
