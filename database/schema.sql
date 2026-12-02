CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  balance BIGINT NOT NULL DEFAULT 0 CHECK (balance >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS deposits (
  id UUID PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  amount BIGINT NOT NULL CHECK (amount >= 10000),
  content TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PAID','FAILED','EXPIRED')),
  apipay_public_id TEXT,
  pay_url TEXT,
  qr_url TEXT,
  transaction_id TEXT UNIQUE,
  reference_code TEXT,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS deposits_user_created_idx ON deposits(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS wallet_ledger (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  deposit_id UUID NOT NULL UNIQUE REFERENCES deposits(id),
  transaction_id TEXT NOT NULL UNIQUE,
  amount BIGINT NOT NULL CHECK (amount > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==========================================
-- BẢNG MỚI CHO VIỆC MUA BÁN SẢN PHẨM
-- ==========================================

CREATE TABLE IF NOT EXISTS products (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  price BIGINT NOT NULL CHECK (price >= 0),
  category TEXT NOT NULL,
  image_url TEXT,
  file_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchases (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  product_id BIGINT NOT NULL REFERENCES products(id),
  amount BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, product_id)
);

-- Thêm dữ liệu mẫu (Bạn có thể sửa lại link file_url theo ý muốn)
INSERT INTO products (name, description, price, category, image_url, file_url) VALUES 
('REGEDIT IPHONE', 'HỖ TRỢ KÉO TÂM KHÔNG PHẢI PHẦN MỀM THỨ 3', 50000, 'regedit', 'https://cdn.upanhlaylink.com/i/OIvMH6tA.png', 'https://www.mediafire.com/file/w3py3hxufe5h0gf/REGEDIT+IPHONE.mobileconfig/file'),
('REGEDIT ANDROI', 'HỖ TRỢ KÉO TÂM KHÔNG PHẢI PHẦN MỀM THỨ 3', 50000, 'regedit', 'https://cdn.upanhlaylink.com/i/cEsAtUFj.png', 'https://www.mediafire.com/file/37tta4gpokwq7l3/REGEDIT+ANDROI.crt/file'),
('REGEDIT IPHONE SUPER', 'TỐI ƯU TRẢI NGHIỆM VÀ ĐỘ NHẠY IPHONE', 100000, 'regedit', 'https://cdn.upanhlaylink.com/i/Rlih7hNH.png', 'https://www.mediafire.com/file/6p1s62ma9g2a15u/REGEDIT+IPHONE+SUPER.voicecontrolcommands/file'),
('NHẸ TÂM IPHONE', 'TÙY CHỈNH CẢM GIÁC VUỐT VÀ ĐỘ MƯỢT KHI THAO TÁC TRÊN IPHONE', 50000, 'nhetam', 'https://cdn.upanhlaylink.com/i/VvrZGLLs.png', 'https://www.mediafire.com/file/tnwqxwuy8t5ty9e/NHE_TAM_IPHONE.mobileconfig/file'),
('GONEX SUPERMAX IPHOEN', 'TỐI ƯU CẢM GIÁC VUỐT VÀ ĐỘ MƯỢT KHI THAO TÁC TRÊN IPHONE', 150000, 'gonex', 'https://cdn.upanhlaylink.com/i/QgJyvHrw.png', 'https://www.mediafire.com/file/3pikx68yfd2nxo5/GONEX+SUPERMAX+.accessibilityPunctuationGroup/file'),
('APP HỖ TRỢ ANDROID', 'ỨNG DỤNG HỖ TRỢ TỐI ƯU VÀ TRẢI NGHIỆM TRÊN ANDROID', 200000, 'app', 'https://cdn.upanhlaylink.com/i/oQRvLnmn.png', 'https://www.mediafire.com/file/hto1kcr58tdwikx/MINHDUC-ANDROID-ELITE-DEBUG.apk/file'),
('APP HỖ TRỢ IPHONE', 'ỨNG DỤNG HỖ TRỢ TỐI ƯU VÀ TRẢI NGHIỆM TRÊN IPHONE', 200000, 'app', 'https://cdn.upanhlaylink.com/i/QLI3W9kV.png', 'https://www.mediafire.com/file/rw4fkd9pgyc12hf/ADMIN_MINHDUC_1.0.0_1795756819.ipa/file');
