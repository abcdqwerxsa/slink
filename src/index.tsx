import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { serveStatic } from 'hono/cloudflare-workers'

type Bindings = {
  DB: D1Database
}

const app = new Hono<{ Bindings: Bindings }>()

// 启用 CORS
app.use('/api/*', cors())

// 提供静态文件
app.use('/static/*', serveStatic({ root: './public' }))

// 生成随机短代码
function generateShortCode(length = 6): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let result = ''
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return result
}

// API: 创建短链接
app.post('/api/shorten', async (c) => {
  try {
    const { url, customCode } = await c.req.json()
    
    if (!url) {
      return c.json({ error: '请提供 URL' }, 400)
    }

    // 验证 URL 格式
    try {
      new URL(url)
    } catch {
      return c.json({ error: '无效的 URL 格式' }, 400)
    }

    const { env } = c

    // 初始化数据库表（如果不存在）
    await env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS short_links (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        short_code TEXT UNIQUE NOT NULL,
        original_url TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        visits INTEGER DEFAULT 0
      )
    `).run()

    await env.DB.prepare(`
      CREATE INDEX IF NOT EXISTS idx_short_code ON short_links(short_code)
    `).run()

    let shortCode = customCode || generateShortCode()

    // 检查自定义代码是否已存在
    if (customCode) {
      const existing = await env.DB.prepare(
        'SELECT * FROM short_links WHERE short_code = ?'
      ).bind(customCode).first()

      if (existing) {
        return c.json({ error: '自定义短代码已被使用' }, 409)
      }
    } else {
      // 确保生成的代码唯一
      let attempts = 0
      while (attempts < 5) {
        const existing = await env.DB.prepare(
          'SELECT * FROM short_links WHERE short_code = ?'
        ).bind(shortCode).first()

        if (!existing) break
        
        shortCode = generateShortCode()
        attempts++
      }
    }

    // 插入短链接
    const result = await env.DB.prepare(
      'INSERT INTO short_links (short_code, original_url) VALUES (?, ?)'
    ).bind(shortCode, url).run()

    return c.json({
      success: true,
      shortCode,
      shortUrl: `${new URL(c.req.url).origin}/${shortCode}`,
      originalUrl: url
    })
  } catch (error) {
    console.error('创建短链接失败:', error)
    return c.json({ error: '服务器错误' }, 500)
  }
})

// API: 获取所有短链接
app.get('/api/links', async (c) => {
  try {
    const { env } = c

    const { results } = await env.DB.prepare(
      'SELECT * FROM short_links ORDER BY created_at DESC LIMIT 100'
    ).all()

    return c.json({ links: results || [] })
  } catch (error) {
    console.error('获取链接失败:', error)
    return c.json({ error: '服务器错误' }, 500)
  }
})

// API: 获取链接统计
app.get('/api/stats/:code', async (c) => {
  try {
    const { env } = c
    const code = c.req.param('code')

    const link = await env.DB.prepare(
      'SELECT * FROM short_links WHERE short_code = ?'
    ).bind(code).first()

    if (!link) {
      return c.json({ error: '短链接不存在' }, 404)
    }

    return c.json(link)
  } catch (error) {
    console.error('获取统计失败:', error)
    return c.json({ error: '服务器错误' }, 500)
  }
})

// 短链接重定向
app.get('/:code', async (c) => {
  try {
    const { env } = c
    const code = c.req.param('code')

    const link = await env.DB.prepare(
      'SELECT * FROM short_links WHERE short_code = ?'
    ).bind(code).first() as any

    if (!link) {
      return c.html(`
        <!DOCTYPE html>
        <html lang="zh-CN">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>链接不存在</title>
            <script src="https://cdn.tailwindcss.com"></script>
        </head>
        <body class="bg-gray-100 flex items-center justify-center min-h-screen">
            <div class="bg-white p-8 rounded-lg shadow-md text-center">
                <h1 class="text-2xl font-bold text-red-600 mb-4">404</h1>
                <p class="text-gray-700 mb-4">短链接不存在</p>
                <a href="/" class="text-blue-600 hover:underline">返回首页</a>
            </div>
        </body>
        </html>
      `, 404)
    }

    // 更新访问次数
    await env.DB.prepare(
      'UPDATE short_links SET visits = visits + 1 WHERE short_code = ?'
    ).bind(code).run()

    // 重定向到原始 URL
    return c.redirect(link.original_url)
  } catch (error) {
    console.error('重定向失败:', error)
    return c.text('服务器错误', 500)
  }
})

// 首页
app.get('/', (c) => {
  return c.html(`
    <!DOCTYPE html>
    <html lang="zh-CN">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>短链生成器</title>
        <script src="https://cdn.tailwindcss.com"></script>
        <link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet">
    </head>
    <body class="bg-gradient-to-br from-blue-50 to-indigo-100 min-h-screen">
        <div class="container mx-auto px-4 py-8 max-w-4xl">
            <!-- 标题 -->
            <div class="text-center mb-8">
                <h1 class="text-4xl font-bold text-gray-800 mb-2">
                    <i class="fas fa-link text-blue-600"></i>
                    短链生成器
                </h1>
                <p class="text-gray-600">快速创建和管理你的短链接</p>
            </div>

            <!-- 创建短链表单 -->
            <div class="bg-white rounded-lg shadow-md p-6 mb-8">
                <h2 class="text-xl font-semibold mb-4 text-gray-800">创建新短链</h2>
                <form id="createForm" class="space-y-4">
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-2">
                            原始链接 *
                        </label>
                        <input 
                            type="url" 
                            id="originalUrl" 
                            placeholder="https://example.com" 
                            required
                            class="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        >
                    </div>
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-2">
                            自定义短代码（可选）
                        </label>
                        <input 
                            type="text" 
                            id="customCode" 
                            placeholder="例如: my-link" 
                            pattern="[a-zA-Z0-9-_]+"
                            class="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        >
                        <p class="text-sm text-gray-500 mt-1">只能包含字母、数字、横线和下划线</p>
                    </div>
                    <button 
                        type="submit"
                        class="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-md transition duration-200"
                    >
                        <i class="fas fa-magic mr-2"></i>生成短链
                    </button>
                </form>

                <!-- 成功消息 -->
                <div id="successMessage" class="hidden mt-4 p-4 bg-green-50 border border-green-200 rounded-md">
                    <p class="text-green-800 font-semibold mb-2">短链创建成功！</p>
                    <div class="flex items-center space-x-2">
                        <input 
                            type="text" 
                            id="shortUrl" 
                            readonly 
                            class="flex-1 px-3 py-2 bg-white border border-green-300 rounded-md text-sm"
                        >
                        <button 
                            onclick="copyToClipboard()"
                            class="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-md transition duration-200"
                        >
                            <i class="fas fa-copy"></i> 复制
                        </button>
                    </div>
                </div>

                <!-- 错误消息 -->
                <div id="errorMessage" class="hidden mt-4 p-4 bg-red-50 border border-red-200 rounded-md">
                    <p class="text-red-800" id="errorText"></p>
                </div>
            </div>

            <!-- 最近的短链列表 -->
            <div class="bg-white rounded-lg shadow-md p-6">
                <h2 class="text-xl font-semibold mb-4 text-gray-800">
                    <i class="fas fa-list mr-2"></i>最近的短链
                </h2>
                <div id="linksList" class="space-y-3">
                    <p class="text-gray-500 text-center py-4">加载中...</p>
                </div>
            </div>
        </div>

        <script src="https://cdn.jsdelivr.net/npm/axios@1.6.0/dist/axios.min.js"></script>
        <script>
            // 创建短链
            document.getElementById('createForm').addEventListener('submit', async (e) => {
                e.preventDefault()
                
                const url = document.getElementById('originalUrl').value
                const customCode = document.getElementById('customCode').value

                try {
                    const response = await axios.post('/api/shorten', {
                        url,
                        customCode: customCode || undefined
                    })

                    // 显示成功消息
                    document.getElementById('shortUrl').value = response.data.shortUrl
                    document.getElementById('successMessage').classList.remove('hidden')
                    document.getElementById('errorMessage').classList.add('hidden')

                    // 重置表单
                    document.getElementById('createForm').reset()

                    // 刷新列表
                    loadLinks()
                } catch (error) {
                    // 显示错误消息
                    document.getElementById('errorText').textContent = 
                        error.response?.data?.error || '创建失败，请重试'
                    document.getElementById('errorMessage').classList.remove('hidden')
                    document.getElementById('successMessage').classList.add('hidden')
                }
            })

            // 复制到剪贴板
            function copyToClipboard() {
                const shortUrl = document.getElementById('shortUrl')
                shortUrl.select()
                document.execCommand('copy')
                
                // 显示复制成功提示
                const btn = event.target.closest('button')
                const originalText = btn.innerHTML
                btn.innerHTML = '<i class="fas fa-check"></i> 已复制'
                setTimeout(() => {
                    btn.innerHTML = originalText
                }, 2000)
            }

            // 加载链接列表
            async function loadLinks() {
                try {
                    const response = await axios.get('/api/links')
                    const links = response.data.links

                    const linksList = document.getElementById('linksList')
                    
                    if (links.length === 0) {
                        linksList.innerHTML = '<p class="text-gray-500 text-center py-4">暂无短链</p>'
                        return
                    }

                    linksList.innerHTML = links.map(link => \`
                        <div class="border border-gray-200 rounded-md p-4 hover:bg-gray-50 transition">
                            <div class="flex items-start justify-between">
                                <div class="flex-1 min-w-0">
                                    <div class="flex items-center space-x-2 mb-2">
                                        <span class="font-mono font-semibold text-blue-600">
                                            /\${link.short_code}
                                        </span>
                                        <span class="text-gray-400">→</span>
                                        <a href="\${link.original_url}" 
                                           target="_blank" 
                                           class="text-gray-600 hover:text-blue-600 truncate text-sm">
                                            \${link.original_url}
                                        </a>
                                    </div>
                                    <div class="flex items-center space-x-4 text-xs text-gray-500">
                                        <span>
                                            <i class="fas fa-eye mr-1"></i>
                                            访问: \${link.visits}
                                        </span>
                                        <span>
                                            <i class="fas fa-clock mr-1"></i>
                                            创建于: \${new Date(link.created_at).toLocaleString('zh-CN')}
                                        </span>
                                    </div>
                                </div>
                                <button 
                                    onclick="copyLink('\${window.location.origin}/\${link.short_code}')"
                                    class="ml-4 text-gray-500 hover:text-blue-600 transition"
                                    title="复制链接"
                                >
                                    <i class="fas fa-copy"></i>
                                </button>
                            </div>
                        </div>
                    \`).join('')
                } catch (error) {
                    console.error('加载链接失败:', error)
                    document.getElementById('linksList').innerHTML = 
                        '<p class="text-red-500 text-center py-4">加载失败</p>'
                }
            }

            // 复制链接
            function copyLink(url) {
                navigator.clipboard.writeText(url).then(() => {
                    const btn = event.target.closest('button')
                    const originalHTML = btn.innerHTML
                    btn.innerHTML = '<i class="fas fa-check text-green-600"></i>'
                    setTimeout(() => {
                        btn.innerHTML = originalHTML
                    }, 2000)
                })
            }

            // 页面加载时获取链接列表
            loadLinks()
        </script>
    </body>
    </html>
  `)
})

export default app
