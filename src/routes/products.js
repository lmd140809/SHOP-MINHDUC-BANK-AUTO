import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth } from "../auth.js";
const router = Router();

router.get("/", async (_req,res,next) => {
  try {
    const r = await pool.query("SELECT id,name,description,image_url,category,price,downloads FROM products WHERE active=TRUE AND price >= 1000 ORDER BY id");
    res.json({products:r.rows});
  } catch(e){next(e);}
});

router.post("/:id/buy", requireAuth, async (req,res,next) => {
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    const userId=Number(req.user.sub), productId=String(req.params.id);
    // Serialize purchase requests for the same account to prevent duplicate debits on rapid/double taps.
    const wallet=await client.query("SELECT balance FROM users WHERE id=$1 FOR UPDATE",[userId]);
    if(!wallet.rowCount){await client.query("ROLLBACK");return res.status(401).json({error:"Tài khoản không tồn tại"});}
    const p=await client.query("SELECT id,price FROM products WHERE id=$1 AND active=TRUE AND price >= 1000 FOR SHARE",[productId]);
    if(!p.rowCount){await client.query("ROLLBACK");return res.status(404).json({error:"Sản phẩm không tồn tại"});}
    const owned=await client.query("SELECT id FROM purchases WHERE user_id=$1 AND product_id=$2",[userId,productId]);
    if(owned.rowCount){
      const w=await client.query("SELECT balance FROM users WHERE id=$1",[userId]);
      await client.query("COMMIT");
      return res.json({alreadyOwned:true,balance:w.rows[0]?.balance??0,downloadUrl:`/api/products/${encodeURIComponent(productId)}/download`,message:"Bạn đã sở hữu sản phẩm này. Nhấn nút lấy link để tải."});
    }
    const price=Number(p.rows[0].price);
    const debit=await client.query("UPDATE users SET balance=balance-$1 WHERE id=$2 AND balance >= $1 RETURNING balance",[price,userId]);
    if(!debit.rowCount){await client.query("ROLLBACK");return res.status(400).json({error:"Số dư không đủ. Vui lòng nạp tiền vào ví."});}
    const inserted=await client.query("INSERT INTO purchases(user_id,product_id,price) VALUES($1,$2,$3) RETURNING id",[userId,productId,price]);
    const purchaseId=inserted.rows[0].id;
    await client.query("COMMIT");
    return res.json({success:true,purchaseId,balance:debit.rows[0].balance,downloadUrl:`/api/products/${encodeURIComponent(productId)}/download`,message:"Mua hàng thành công! Link tải sản phẩm đã sẵn sàng."});
  } catch(e){await client.query("ROLLBACK").catch(()=>{});next(e);}
  finally{client.release();}
});

router.get("/me/purchases", requireAuth, async (req,res,next)=>{
  try {
    const r=await pool.query(`SELECT p.id,p.product_id,p.price,p.created_at,pr.name,pr.image_url,
             CASE WHEN LOWER(pr.category) IN ('regedit','nhetam') THEN pr.video_url ELSE NULL END AS video_url,
             pr.category
      FROM purchases p JOIN products pr ON pr.id=p.product_id
      WHERE p.user_id=$1 ORDER BY p.created_at DESC`,[Number(req.user.sub)]);
    res.json({purchases:r.rows});
  } catch(e){next(e);}
});

router.get("/:id/download", requireAuth, async (req,res,next)=>{
  try {
    const r=await pool.query(`SELECT pr.file_url, pr.video_url, pr.category FROM purchases pu
      JOIN products pr ON pr.id=pu.product_id
      WHERE pu.user_id=$1 AND pu.product_id=$2`,
      [Number(req.user.sub),String(req.params.id)]);
    if(!r.rowCount)return res.status(403).json({error:"Bạn cần mua sản phẩm trước khi tải."});
    const product=r.rows[0];
    const url=String(product.file_url||"");
    if(!/^https:\/\//i.test(url))return res.status(503).json({error:"Admin chưa cấu hình link tải."});
    await pool.query("UPDATE products SET downloads=downloads+1 WHERE id=$1",[String(req.params.id)]);
    const videoUrl=["regedit","nhetam"].includes(String(product.category||"").toLowerCase())
      ? (String(product.video_url||"") || null) : null;
    res.json({url,videoUrl,category:product.category});
  } catch(e){next(e);}
});
export default router;
