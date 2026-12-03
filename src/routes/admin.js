import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth } from "../auth.js";
const router = Router();
const adminOnly = (req,res,next) => {
  const allowed = String(process.env.ADMIN_EMAILS || "").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);
  if (!allowed.includes(String(req.user.email || "").toLowerCase()))
    return res.status(403).json({error:"Tài khoản không có quyền quản trị. Hãy cấu hình ADMIN_EMAILS trên Render."});
  next();
};
router.use(requireAuth, adminOnly);

async function audit(req, action, type=null, id=null, details={}) {
  await pool.query(
    "INSERT INTO admin_audit_logs(admin_email,action,target_type,target_id,details) VALUES($1,$2,$3,$4,$5)",
    [req.user.email,action,type,id,JSON.stringify(details)]
  );
}
const validUrl = v => !v || /^https:\/\//i.test(String(v));
const validPrice = v => Number.isSafeInteger(Number(v)) && Number(v) >= 1000 && Number(v) <= 100000000;

router.get("/overview", async (_req,res,next)=>{
  try {
    const [users,products,orders,deposits,revenue,logins] = await Promise.all([
      pool.query("SELECT COUNT(*)::int AS count FROM users"),
      pool.query("SELECT COUNT(*) FILTER (WHERE active)::int AS active, COUNT(*)::int AS total FROM products"),
      pool.query("SELECT COUNT(*)::int AS count FROM purchases"),
      pool.query("SELECT COUNT(*) FILTER (WHERE status='PAID')::int AS paid, COUNT(*) FILTER (WHERE status='PENDING')::int AS pending FROM deposits"),
      pool.query("SELECT COALESCE(SUM(price),0)::bigint AS total FROM purchases"),
      pool.query("SELECT COUNT(*)::int AS count FROM login_events WHERE created_at >= NOW()-INTERVAL '24 hours'")
    ]);
    res.json({users:users.rows[0].count,products:products.rows[0],orders:orders.rows[0].count,deposits:deposits.rows[0],purchaseRevenue:revenue.rows[0].total,logins24h:logins.rows[0].count});
  } catch(e){next(e);}
});
router.get("/products", async (_req,res,next)=>{
  try {const r=await pool.query("SELECT id,name,description,price,category,image_url,file_url,active,downloads,created_at FROM products ORDER BY id DESC");res.json({products:r.rows});}
  catch(e){next(e);}
});
router.post("/products", async (req,res,next)=>{
  try {
    const {name,description,price,category,image_url,file_url}=req.body||{};
    if(!String(name||"").trim()||!validPrice(price)||!String(category||"").trim()||!validUrl(image_url)||!/^https:\/\//i.test(String(file_url||"")))
      return res.status(400).json({error:"Tên, danh mục, giá từ 1.000đ và các URL HTTPS hợp lệ là bắt buộc"});
    const r=await pool.query(
      `INSERT INTO products(name,description,price,category,image_url,file_url,active)
       VALUES($1,$2,$3,$4,$5,$6,TRUE) RETURNING *`,
      [String(name).trim().slice(0,160),String(description||"").slice(0,1200),Number(price),String(category).trim().slice(0,60),image_url||null,file_url]
    );
    await audit(req,"product.create","product",r.rows[0].id,{name:r.rows[0].name,price:r.rows[0].price});
    res.status(201).json({product:r.rows[0]});
  } catch(e){next(e);}
});
router.patch("/products/:id", async (req,res,next)=>{
  try {
    const old=await pool.query("SELECT * FROM products WHERE id=$1",[req.params.id]);
    if(!old.rowCount)return res.status(404).json({error:"Không tìm thấy sản phẩm"});
    const o=old.rows[0], b=req.body||{};
    const name=b.name===undefined?o.name:String(b.name).trim();
    const description=b.description===undefined?o.description:String(b.description);
    const price=b.price===undefined?Number(o.price):Number(b.price);
    const category=b.category===undefined?o.category:String(b.category);
    const image=b.image_url===undefined?o.image_url:b.image_url;
    const file=b.file_url===undefined?o.file_url:b.file_url;
    const active=b.active===undefined?o.active:Boolean(b.active);
    if(!name||!validPrice(price)||!category||!validUrl(image)||!/^https:\/\//i.test(String(file||"")))return res.status(400).json({error:"Dữ liệu sản phẩm không hợp lệ. Giá phải từ 1.000đ."});
    const r=await pool.query(
      `UPDATE products SET name=$1,description=$2,price=$3,category=$4,image_url=$5,file_url=$6,active=$7 WHERE id=$8 RETURNING *`,
      [name.slice(0,160),String(description||"").slice(0,1200),price,category.slice(0,60),image||null,file,active,req.params.id]
    );
    await audit(req,"product.update","product",req.params.id,{name,price,active});
    res.json({product:r.rows[0]});
  } catch(e){next(e);}
});
router.delete("/products/:id", async (req,res,next)=>{
  try {
    const r=await pool.query("UPDATE products SET active=FALSE WHERE id=$1 RETURNING id,name",[req.params.id]);
    if(!r.rowCount)return res.status(404).json({error:"Không tìm thấy sản phẩm"});
    await audit(req,"product.archive","product",req.params.id,{name:r.rows[0].name});
    res.json({success:true,message:"Đã ẩn sản phẩm. Lịch sử mua hàng được giữ nguyên."});
  } catch(e){next(e);}
});
router.get("/users", async (_req,res,next)=>{
  try {const r=await pool.query("SELECT id,email,balance,is_active,created_at FROM users ORDER BY created_at DESC LIMIT 300");res.json({users:r.rows});}
  catch(e){next(e);}
});
router.patch("/users/:id/status", async (req,res,next)=>{
  try {
    if (String(req.params.id) === String(req.user.sub))
      return res.status(400).json({error:"Không thể tự khóa tài khoản quản trị đang sử dụng"});
    const active = req.body?.active;
    if (typeof active !== "boolean") return res.status(400).json({error:"Trạng thái tài khoản không hợp lệ"});
    const r=await pool.query("UPDATE users SET is_active=$1,token_version=token_version+1 WHERE id=$2 RETURNING id,email,is_active",[active,req.params.id]);
    if(!r.rowCount)return res.status(404).json({error:"Không tìm thấy người dùng"});
    await audit(req,active?"user.enable":"user.disable","user",req.params.id,{email:r.rows[0].email});
    res.json({user:r.rows[0]});
  } catch(e){next(e);}
});
router.get("/orders", async (_req,res,next)=>{
  try {const r=await pool.query(`SELECT pu.id,pu.user_id,u.email,pu.product_id,p.name,pu.price,pu.created_at FROM purchases pu JOIN users u ON u.id=pu.user_id JOIN products p ON p.id=pu.product_id ORDER BY pu.created_at DESC LIMIT 300`);res.json({orders:r.rows});}
  catch(e){next(e);}
});
router.get("/deposits", async (_req,res,next)=>{
  try {const r=await pool.query(`SELECT d.id,d.user_id,u.email,d.amount,d.content,d.status,d.transaction_id,d.reference_code,d.created_at,d.paid_at FROM deposits d JOIN users u ON u.id=d.user_id ORDER BY d.created_at DESC LIMIT 300`);res.json({deposits:r.rows});}
  catch(e){next(e);}
});
router.get("/activity", async (_req,res,next)=>{
  try {
    const [logins,auditRows]=await Promise.all([
      pool.query("SELECT id,email,success,ip_address,user_agent,created_at FROM login_events ORDER BY created_at DESC LIMIT 100"),
      pool.query("SELECT id,admin_email,action,target_type,target_id,details,created_at FROM admin_audit_logs ORDER BY created_at DESC LIMIT 100")
    ]);
    res.json({logins:logins.rows,audit:auditRows.rows});
  } catch(e){next(e);}
});
export default router;
