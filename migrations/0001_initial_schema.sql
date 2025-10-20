-- 短链接表
CREATE TABLE IF NOT EXISTS short_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  short_code TEXT UNIQUE NOT NULL,
  original_url TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  visits INTEGER DEFAULT 0
);

-- 创建索引以加速查询
CREATE INDEX IF NOT EXISTS idx_short_code ON short_links(short_code);
CREATE INDEX IF NOT EXISTS idx_created_at ON short_links(created_at);
