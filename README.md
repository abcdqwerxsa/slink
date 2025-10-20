# 短链生成器

## 项目概述
- **名称**: 短链生成器
- **目标**: 快速创建和管理短链接的 Web 应用
- **主要功能**: 
  - 生成随机短代码或自定义短代码
  - 短链接重定向
  - 访问次数统计
  - 链接列表管理

## 当前已实现功能
✅ 创建短链接（随机生成或自定义短代码）
✅ 短链接重定向到原始 URL
✅ 访问次数自动统计
✅ 查看所有短链接列表
✅ 一键复制短链接
✅ 响应式前端界面（Tailwind CSS）
✅ Cloudflare D1 数据库集成

## 功能入口 URI
- **主页**: `/` - 短链生成器界面
- **创建短链**: `POST /api/shorten` 
  - 参数: `{"url": "https://example.com", "customCode": "可选自定义代码"}`
  - 返回: `{"success": true, "shortCode": "abc123", "shortUrl": "..."}`
- **获取链接列表**: `GET /api/links`
  - 返回: `{"links": [...]}`
- **获取链接统计**: `GET /api/stats/:code`
  - 返回: 短链接详细信息和访问次数
- **短链接重定向**: `GET /:code` - 自动重定向到原始 URL

## URL
- **本地开发**: http://localhost:3000
- **Sandbox 演示**: https://3000-ia8mr51xh87cidcblkaod-2e1b9533.sandbox.novita.ai
- **生产环境**: https://webapp-58b.pages.dev
- **最新部署**: https://a017b0d0.webapp-58b.pages.dev

## 数据架构
### 数据模型
```sql
short_links (
  id INTEGER PRIMARY KEY,
  short_code TEXT UNIQUE,      -- 短代码
  original_url TEXT,           -- 原始 URL
  created_at DATETIME,         -- 创建时间
  visits INTEGER               -- 访问次数
)
```

### 存储服务
- **Cloudflare D1**: SQLite 全球分布式数据库
- **本地开发**: `.wrangler/state/v3/d1` 本地 SQLite

### 数据流
1. 用户提交 URL → API 生成短代码 → 存入 D1 数据库
2. 访问短链接 → 查询数据库 → 更新访问次数 → 重定向到原始 URL
3. 查看列表 → 从 D1 读取所有链接记录

## 用户指南
1. **创建短链接**:
   - 在首页输入原始 URL
   - 可选择自定义短代码（只能包含字母、数字、横线、下划线）
   - 点击"生成短链"按钮
   - 复制生成的短链接

2. **使用短链接**:
   - 直接访问 `域名/短代码`
   - 自动重定向到原始 URL
   - 访问次数自动累计

3. **管理短链接**:
   - 首页底部查看所有短链接列表
   - 显示访问次数和创建时间
   - 点击复制按钮快速复制链接

## 部署说明
### 平台
- **目标**: Cloudflare Pages
- **状态**: ✅ 已成功部署

### 技术栈
- **后端**: Hono (v4.10.1)
- **前端**: HTML + Tailwind CSS + Axios
- **数据库**: Cloudflare D1 (SQLite)
- **运行时**: Cloudflare Workers

### 本地开发
```bash
# 构建项目
npm run build

# 应用数据库迁移
npm run db:migrate:local

# 启动开发服务器
pm2 start ecosystem.config.cjs

# 测试
curl http://localhost:3000
```

### 部署到 Cloudflare Pages
```bash
# 1. 配置 Cloudflare API Token
setup_cloudflare_api_key

# 2. 创建 D1 数据库
npx wrangler d1 create webapp-production
# 复制返回的 database_id 到 wrangler.jsonc

# 3. 应用数据库迁移（生产环境）
npm run db:migrate:prod

# 4. 创建 Pages 项目
npx wrangler pages project create webapp --production-branch main

# 5. 部署
npm run deploy:prod
```

## 待实现功能
- [ ] 链接过期时间设置
- [ ] 链接密码保护
- [ ] 自定义域名支持
- [ ] 详细的访问统计（地理位置、设备类型等）
- [ ] 批量导入链接
- [ ] API 密钥认证
- [ ] 链接编辑和删除功能

## 建议的下一步开发
1. **链接管理增强**: 添加编辑和删除功能
2. **统计可视化**: 使用 Chart.js 展示访问趋势
3. **用户系统**: 支持多用户，每个用户管理自己的链接
4. **QR 码生成**: 为每个短链接生成二维码
5. **链接分组**: 支持标签或分类管理链接

## 最后更新
- **日期**: 2025-10-20
- **版本**: v1.0.0
