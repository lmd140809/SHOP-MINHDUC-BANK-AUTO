import { Router } from "express";
import crypto from "node:crypto";
import { pool } from "../db.js";
import { requireAuth } from "../auth.js";
const router = Router();
const files = (() => { try { return JSON.parse(process.env.PRODUCT_FILES_JSON || "{}"); } catch { return {}; } })();
router.get("/", async (_req,res,next) => {
  try { const r=await pool.query("SELECT id,name,description,image_url,category,price,downloads FROM products WHERE active=TRUE ORDER BY id"); res.json({products:r.rows}); }
  catch(e){next(e);}
});
router.post("/:id/buy", requireAuth, async (req,res,next) => {
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    const userId=Number(req.user.sub), productId=String(req.params.id);
    const p=await client.query("SELECT id,price FROM products WHERE id=$1 AND active=TRUE FOR SHARE",[productId]);
    if(!p.rowCount){await client.query("ROLLBACK");return res.status(404).json({error:"Sản phẩm không tồn tại"});}
    const owned=await client.query("SELECT id FROM purchases WHERE user_id=$1 AND product_id=$2",[userId,productId]);
    if(owned.rowCount){await client.query("COMMIT");return res.json({alreadyOwned:true,message:"Bạn đã mua sản phẩm này",balance:(await client.query("SELECT balance FROM users WHERE id=$1",[userId])).rows[0].balance});}
    const debit=await client.query("UPDATE users SET balance=balance-$1 WHERE id=$2 AND balance >= $1 RETURNING balance",[p.rows[0].price,userId]);
    if(!debit.rowCount){await client.query("ROLLBACK");return res.status(400).json({error:"Số dư không đủ. Vui lòng nạp thêm tiền."});}
    const purchaseId=crypto.randomUUID();
    await client.query("INSERT INTO purchases(id,user_id,product_id,price) VALUES($1,$2,$3,$4)",[purchaseId,userId,productId,p.rows[0].price]);
    await client.query("COMMIT");
    res.json({success:true,purchaseId,balance:debit.rows[0].balance,message:"Mua hàng thành công. Bạn có thể tải trong mục Tài khoản."});
  } catch(e){await client.query("ROLLBACK");next(e);} finally{client.release();}
});
router.get("/:id/download", requireAuth, async (req,res,next) => {
  try {
    const own=await pool.query("SELECT 1 FROM purchases WHERE user_id=$1 AND product_id=$2",[Number(req.user.sub),String(req.params.id)]);
    if(!own.rowCount)return res.status(403).json({error:"Bạn cần mua sản phẩm trước khi tải"});
    const url=files[String(req.params.id)];
    if(!url || !/^https:\/\//i.test(url))return res.status(503).json({error:"Admin chưa cấu hình link tải cho sản phẩm này"});
    await pool.query("UPDATE products SET downloads=downloads+1 WHERE id=$1",[String(req.params.id)]);
    res.json({url});
  } catch(e){next(e);}
});
router.get("/me/purchases", requireAuth, async (req,res,next)=>{
  try {const r=await pool.query(`SELECT p.id,p.product_id,p.price,p.created_at,pr.name,pr.image_url FROM purchases p JOIN products pr ON pr.id=p.product_id WHERE p.user_id=$1 ORDER BY p.created_at DESC`,[Number(req.user.sub)]);res.json({purchases:r.rows});}
  catch(e){next(e);}
});
export default router;
