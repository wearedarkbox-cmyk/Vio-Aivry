try {
  const { AsyncLocalStorage } = require('async_hooks')
  if (!globalThis.AsyncLocalStorage) globalThis.AsyncLocalStorage = AsyncLocalStorage
} catch (e) {}

const fs = require('fs')
const path = require('path')
const http = require('http')

// Load environment variables early
try {
  require('dotenv').config({ path: path.join(__dirname, '.env.local') })
} catch (e) {}

const emailRouter = require('./email-service/email-router')
const authPages = require('./auth-pages')
const authLimit = require('./auth-limit')
const automationsHandler = require('./automations-handler')
const flowsHandler = require('./flows-handler')
const whatsappHandler = require('./whatsapp-handler')
const inviteSignupHandler = require('./invite-signup-handler')

// Scripts and styles injected into HTML responses
const CACHE_VERSION = 'v=2.3.6_' + Date.now()
const HEAD_TAGS = '<link rel="preload" href="/logo-dark.png" as="image"><style id="vio-theme-css">html.dark img[src*="logo.png"], html[data-mode="dark"] img[src*="logo.png"], html[data-theme="dark"] img[src*="logo.png"], .dark img[src*="logo.png"] { content: url("/logo-dark.png") !important; }</style>'
const SCRIPT_TAGS = `<script src="/password-toggle.js?${CACHE_VERSION}" defer></script><script src="/vio-enhancements.js?${CACHE_VERSION}" defer></script>`

const originalCreateServer = http.createServer
http.createServer = function (requestListener) {
  const wrappedListener = (req, res) => {
    const rawUrl = req.url || '/'
    const parsedPath = rawUrl.split('?')[0]

    // 0. Directly serve public static assets if present on disk
    const publicFilePath = path.join(__dirname, 'public', parsedPath.replace(/^\//, ''))
    if (parsedPath !== '/' && fs.existsSync(publicFilePath) && fs.statSync(publicFilePath).isFile()) {
      const mimeTypes = {
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.svg': 'image/svg+xml',
        '.ico': 'image/x-icon',
        '.js': 'application/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.json': 'application/json; charset=utf-8'
      }
      const ext = path.extname(publicFilePath).toLowerCase()
      const isCode = ext === '.js' || ext === '.css'
      res.writeHead(200, {
        'Content-Type': mimeTypes[ext] || 'application/octet-stream',
        'Cache-Control': isCode ? 'no-cache, no-store, must-revalidate, max-age=0' : 'public, max-age=3600',
        'Pragma': isCode ? 'no-cache' : 'public',
        'Expires': isCode ? '0' : '3600'
      })
      return fs.createReadStream(publicFilePath).pipe(res)
    }

    // Health check endpoint
    if (parsedPath === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify({ status: 'healthy', version: '2.3.7', timestamp: new Date().toISOString() }))
    }

    // 1. Intercept /api/email/*
    if (rawUrl.startsWith('/api/email')) {
      return emailRouter.handle(req, res)
    }

    // 2. Intercept /api/automations/* (create, activate, update, delete without RLS error)
    if (rawUrl.startsWith('/api/automations')) {
      return automationsHandler.handle(req, res)
    }

    // 3. Intercept /api/flows/* (starter templates, flows CRUD, activation without RLS error)
    if (rawUrl.startsWith('/api/flows')) {
      return flowsHandler.handle(req, res)
    }

    // 3b. Intercept WhatsApp app-secret, webhook verification/signature, and config precheck
    if (
      parsedPath === '/api/whatsapp/config/app-secret' ||
      parsedPath === '/api/whatsapp/webhook' ||
      (parsedPath === '/api/whatsapp/config' && req.method === 'POST')
    ) {
      return whatsappHandler.handle(req, res, requestListener)
    }

    // 3c. Intercept invite onboarding signup & member removal (revokes session)
    if (
      (req.method === 'POST' && /^\/api\/invitations\/[^/]+\/signup$/.test(parsedPath)) ||
      (req.method === 'DELETE' && /^\/api\/account\/members\/[^/]+$/.test(parsedPath))
    ) {
      return inviteSignupHandler.handle(req, res)
    }

    // 4. Intercept /api/ai/autoreply/conv_* (Email conversation takeover toggle)
    if (rawUrl.startsWith('/api/ai/autoreply/conv_')) {
      const convId = parsedPath.split('/').pop()
      let bodyStr = ''
      req.on('data', chunk => { bodyStr += chunk })
      req.on('end', () => {
        try {
          const body = JSON.parse(bodyStr || '{}')
          const emailService = require('./email-service/email-service')
          const conv = emailService.takeoverConversation(convId, {
            paused: !!body.paused,
            agentName: 'Agent'
          })
          res.writeHead(200, { 'Content-Type': 'application/json' })
          return res.end(JSON.stringify({ success: true, conversation: conv }))
        } catch (e) {
          res.writeHead(500, { 'Content-Type': 'application/json' })
          return res.end(JSON.stringify({ error: e.message }))
        }
      })
      return
    }

    // 2. Intercept /auth/callback (password reset verification and token exchange)
    if (parsedPath === '/auth/callback' || parsedPath === '/auth/callback/') {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
      const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
      const html = authPages.getAuthCallbackHtml(supabaseUrl, supabaseAnonKey)
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      return res.end(html)
    }

    // 3. Intercept /reset-password (password reset form with eye icon toggle)
    if (parsedPath === '/reset-password' || parsedPath === '/reset-password/') {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
      const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
      const html = authPages.getResetPasswordHtml(supabaseUrl, supabaseAnonKey)
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      return res.end(html)
    }

    // 4. Intercept /api/auth/limit-status (5-user limit check)
    if (parsedPath === '/api/auth/limit-status') {
      authLimit.getUserCount().then(status => {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(status))
      }).catch(err => {
        res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: err.message, allowed: true, count: 0, max: authLimit.MAX_USERS }))
      })
      return
    }

    // 5. Intercept /api/user/delete-account (Account deletion by authenticated user)
    if (parsedPath === '/api/user/delete-account' && req.method === 'POST') {
      let body = ''
      req.on('data', chunk => { body += chunk })
      req.on('end', async () => {
        try {
          const authHeader = req.headers['authorization'] || ''
          const token = authHeader.replace(/^Bearer\s+/i, '').trim()
          if (!token) {
            res.writeHead(401, { 'Content-Type': 'application/json' })
            return res.end(JSON.stringify({ error: 'Authentication token required to delete account' }))
          }

          const { createClient } = require('@supabase/supabase-js')
          const supabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
            { auth: { persistSession: false } }
          )

          const { data: { user }, error: userErr } = await supabase.auth.getUser(token)
          if (userErr || !user) {
            res.writeHead(401, { 'Content-Type': 'application/json' })
            return res.end(JSON.stringify({ error: 'Invalid or expired session. Please sign in again.' }))
          }

          console.log(`[Account Delete] Deleting user account: ${user.id} (${user.email || 'no-email'})`)
          await authLimit.removeUser(user.id)

          res.writeHead(200, {
            'Content-Type': 'application/json',
            'Set-Cookie': [
              'sb-access-token=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax',
              'sb-refresh-token=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax'
            ]
          })
          return res.end(JSON.stringify({ success: true, message: 'Account deleted successfully' }))
        } catch (err) {
          console.error('[Account Delete] Error:', err)
          res.writeHead(500, { 'Content-Type': 'application/json' })
          return res.end(JSON.stringify({ error: err.message || 'Internal server error deleting account' }))
        }
      })
      return
    }

    // For HTML document requests, avoid compression to allow script injection
    const isDocRequest = req.url && !req.url.startsWith('/_next') && !req.url.startsWith('/api') && !req.url.includes('.')
    if (isDocRequest && req.headers['accept-encoding']) {
      delete req.headers['accept-encoding']
    }

    const origWriteHead = res.writeHead
    res.writeHead = function () {
      try {
        res.removeHeader('content-length')
      } catch (e) {}
      return origWriteHead.apply(res, arguments)
    }

    const origWrite = res.write
    const origEnd = res.end
    let isHtml = false

    function checkHtml() {
      if (!isHtml) {
        const ct = res.getHeader('content-type') || ''
        if (typeof ct === 'string' && ct.includes('text/html')) {
          isHtml = true
        }
      }
      return isHtml
    }

    res.write = function (chunk, encoding, callback) {
      if (checkHtml() && chunk) {
        let str = Buffer.isBuffer(chunk) ? chunk.toString(encoding || 'utf8') : String(chunk)
                if (str.includes('</head>')) {
          str = str.replace('</head>', HEAD_TAGS + '</head>')
        }
        if (str.includes('</body>')) {
          str = str.replace('</body>', `${SCRIPT_TAGS}</body>`)
          chunk = Buffer.isBuffer(chunk) ? Buffer.from(str, encoding || 'utf8') : str
        }
      }
      return origWrite.call(res, chunk, encoding, callback)
    }

    res.end = function (chunk, encoding, callback) {
      if (checkHtml() && chunk) {
        let str = Buffer.isBuffer(chunk) ? chunk.toString(encoding || 'utf8') : String(chunk)
                if (str.includes('</head>')) {
          str = str.replace('</head>', HEAD_TAGS + '</head>')
        }
        if (str.includes('</body>')) {
          str = str.replace('</body>', `${SCRIPT_TAGS}</body>`)
          chunk = Buffer.isBuffer(chunk) ? Buffer.from(str, encoding || 'utf8') : str
        }
      }
      return origEnd.call(res, chunk, encoding, callback)
    }

    return requestListener(req, res)
  }
  return originalCreateServer.call(http, wrappedListener)
}

const dir = path.join(__dirname)

process.env.NODE_ENV = 'production'
process.chdir(__dirname)

try {
  const { loadEnvConfig } = require('@next/env')
  loadEnvConfig(dir)
} catch (e) {
  // @next/env fallback
}

const currentPort = parseInt(process.env.PORT, 10) || 3000
// Always bind to 0.0.0.0 in Docker/production so Traefik reverse proxy can connect
const hostname = (process.env.HOSTNAME && process.env.HOSTNAME !== '127.0.0.1' && process.env.HOSTNAME !== 'localhost') ? process.env.HOSTNAME : '0.0.0.0'

let keepAliveTimeout = parseInt(process.env.KEEP_ALIVE_TIMEOUT, 10)
const nextConfig = {"env":{},"webpack":null,"typescript":{"ignoreBuildErrors":false},"typedRoutes":false,"distDir":"./.next","cleanDistDir":true,"assetPrefix":"","cacheMaxMemorySize":52428800,"configOrigin":"next.config.ts","useFileSystemPublicRoutes":true,"generateEtags":true,"pageExtensions":["tsx","ts","jsx","js"],"poweredByHeader":true,"compress":true,"images":{"deviceSizes":[640,750,828,1080,1200,1920,2048,3840],"imageSizes":[32,48,64,96,128,256,384],"path":"/_next/image","loader":"default","loaderFile":"","domains":[],"disableStaticImages":false,"minimumCacheTTL":14400,"formats":["image/webp"],"maximumRedirects":3,"maximumResponseBody":50000000,"dangerouslyAllowLocalIP":false,"dangerouslyAllowSVG":false,"contentSecurityPolicy":"script-src 'none'; frame-src 'none'; sandbox;","contentDispositionType":"attachment","localPatterns":[{"pathname":"**","search":""}],"remotePatterns":[],"qualities":[75],"unoptimized":false,"customCacheHandler":false},"devIndicators":{"position":"bottom-left"},"onDemandEntries":{"maxInactiveAge":60000,"pagesBufferLength":5},"basePath":"","sassOptions":{},"trailingSlash":false,"i18n":null,"productionBrowserSourceMaps":false,"excludeDefaultMomentLocales":true,"reactProductionProfiling":false,"reactStrictMode":null,"reactMaxHeadersLength":6000,"httpAgentOptions":{"keepAlive":true},"logging":{"serverFunctions":true,"browserToTerminal":"warn"},"compiler":{},"expireTime":31536000,"staticPageGenerationTimeout":60,"output":"standalone","modularizeImports":{"@mui/icons-material":{"transform":"@mui/icons-material/{{member}}"},"lodash":{"transform":"lodash/{{member}}"}},"outputFileTracingRoot":dir,"cacheComponents":false,"cacheLife":{"default":{"stale":300,"revalidate":900,"expire":4294967294},"seconds":{"stale":30,"revalidate":1,"expire":60},"minutes":{"stale":300,"revalidate":60,"expire":3600},"hours":{"stale":300,"revalidate":3600,"expire":86400},"days":{"stale":300,"revalidate":86400,"expire":604800},"weeks":{"stale":300,"revalidate":604800,"expire":2592000},"max":{"stale":300,"revalidate":2592000,"expire":31536000}},"cacheHandlers":{},"experimental":{"appNewScrollHandler":false,"useSkewCookie":false,"cssChunking":true,"multiZoneDraftMode":false,"appNavFailHandling":false,"prerenderEarlyExit":true,"serverMinification":true,"linkNoTouchStart":false,"caseSensitiveRoutes":false,"cachedNavigations":false,"partialFallbacks":false,"dynamicOnHover":false,"varyParams":false,"prefetchInlining":false,"preloadEntriesOnStart":true,"clientRouterFilter":true,"clientRouterFilterRedirects":false,"fetchCacheKeyPrefix":"","proxyPrefetch":"flexible","optimisticClientCache":true,"manualClientBasePath":false,"cpus":63,"memoryBasedWorkersCount":false,"imgOptConcurrency":null,"imgOptTimeoutInSeconds":7,"imgOptMaxInputPixels":268402689,"imgOptSequentialRead":null,"imgOptSkipMetadata":null,"isrFlushToDisk":true,"workerThreads":false,"optimizeCss":false,"nextScriptWorkers":false,"scrollRestoration":false,"externalDir":false,"disableOptimizedLoading":false,"gzipSize":true,"craCompat":false,"esmExternals":true,"fullySpecified":false,"swcTraceProfiling":false,"forceSwcTransforms":false,"largePageDataBytes":128000,"typedEnv":false,"parallelServerCompiles":false,"parallelServerBuildTraces":false,"ppr":false,"authInterrupts":false,"webpackMemoryOptimizations":false,"optimizeServerReact":true,"strictRouteTypes":false,"viewTransition":false,"removeUncaughtErrorAndRejectionListeners":false,"validateRSCRequestHeaders":false,"staleTimes":{"dynamic":0,"static":300},"reactDebugChannel":true,"serverComponentsHmrCache":true,"staticGenerationMaxConcurrency":8,"staticGenerationMinPagesPerWorker":25,"transitionIndicator":false,"gestureTransition":false,"inlineCss":false,"useCache":false,"globalNotFound":false,"browserDebugInfoInTerminal":"warn","lockDistDir":true,"proxyClientMaxBodySize":10485760,"hideLogsAfterAbort":false,"mcpServer":true,"turbopackFileSystemCacheForDev":true,"turbopackFileSystemCacheForBuild":false,"turbopackInferModuleSideEffects":true,"turbopackPluginRuntimeStrategy":"childProcesses","optimizePackageImports":["lucide-react","date-fns","lodash-es","ramda","antd","react-bootstrap","ahooks","@ant-design/icons","@headlessui/react","@headlessui-float/react","@heroicons/react/20/solid","@heroicons/react/24/solid","@heroicons/react/24/outline","@visx/visx","@tremor/react","rxjs","@mui/material","@mui/icons-material","recharts","react-use","effect","@effect/schema","@effect/platform","@effect/platform-node","@effect/platform-browser","@effect/platform-bun","@effect/sql","@effect/sql-mssql","@effect/sql-mysql2","@effect/sql-pg","@effect/sql-sqlite-node","@effect/sql-sqlite-bun","@effect/sql-sqlite-wasm","@effect/sql-sqlite-react-native","@effect/rpc","@effect/rpc-http","@effect/typeclass","@effect/experimental","@effect/opentelemetry","@material-ui/core","@material-ui/icons","@tabler/icons-react","mui-core","react-icons/ai","react-icons/bi","react-icons/bs","react-icons/cg","react-icons/ci","react-icons/di","react-icons/fa","react-icons/fa6","react-icons/fc","react-icons/fi","react-icons/gi","react-icons/go","react-icons/gr","react-icons/hi","react-icons/hi2","react-icons/im","react-icons/io","react-icons/io5","react-icons/lia","react-icons/lib","react-icons/lu","react-icons/md","react-icons/pi","react-icons/ri","react-icons/rx","react-icons/si","react-icons/sl","react-icons/tb","react-icons/tfi","react-icons/ti","react-icons/vsc","react-icons/wi"],"trustHostHeader":false,"isExperimentalCompile":false},"htmlLimitedBots":"[\\w-]+-Google|Google-[\\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight","bundlePagesRouterDependencies":false,"configFileName":"next.config.ts","turbopack":{"resolveAlias":{"next-intl/config":"./src/i18n/request.ts"},"root":dir},"distDirRoot":".next"}

nextConfig.outputFileTracingRoot = dir
if (nextConfig.turbopack) {
  nextConfig.turbopack.root = dir
}
if (!nextConfig.experimental) nextConfig.experimental = {}
if (!nextConfig.experimental.instantInsights) {
  nextConfig.experimental.instantInsights = { validationLevel: 'warning' }
}

process.env.__NEXT_PRIVATE_STANDALONE_CONFIG = JSON.stringify(nextConfig)

// Guarantee previewProps across all Next.js internal manifests and caches
const fallbackPreviewProps = {
  previewModeId: "9bf2b2d7f992e6ca6df0ac473ec0bebf",
  previewModeSigningKey: "3f93df10915f479c43ffc371b1a3e0d49bb9de42e93b75da7abcc1f6b129511f",
  previewModeEncryptionKey: "5c9429081bea9b72b379ceb731e1df7fa50994b477d0d10e1b00d18081764165"
}
process.env.__NEXT_PREVIEW_MODE_ID = fallbackPreviewProps.previewModeId
process.env.__NEXT_PREVIEW_MODE_SIGNING_KEY = fallbackPreviewProps.previewModeSigningKey
process.env.__NEXT_PREVIEW_MODE_ENCRYPTION_KEY = fallbackPreviewProps.previewModeEncryptionKey

const previewPropsLocations = [
  path.join(dir, '.next', 'server', 'preview-props.json'),
  path.join(dir, '.next', 'preview-props.json'),
  path.join(dir, 'preview-props.json')
]
for (const p of previewPropsLocations) {
  try {
    fs.mkdirSync(path.dirname(p), { recursive: true })
    if (!fs.existsSync(p)) {
      fs.writeFileSync(p, JSON.stringify(fallbackPreviewProps, null, 2))
    }
  } catch (e) {}
}

try {
  const BaseServer = require('next/dist/server/base-server').default
  if (BaseServer && BaseServer.prototype) {
    const origGetPreviewProps = BaseServer.prototype.getPreviewProps
    BaseServer.prototype.getPreviewProps = function () {
      let res = null
      try {
        if (origGetPreviewProps) res = origGetPreviewProps.call(this)
      } catch (e) {}
      return (res && res.previewModeId) ? res : fallbackPreviewProps
    }
  }
} catch (e) {}

try {
  const NextNodeServer = require('next/dist/server/next-server').default
  if (NextNodeServer && NextNodeServer.prototype) {
    const origNodeGetPreviewProps = NextNodeServer.prototype.getPreviewProps
    NextNodeServer.prototype.getPreviewProps = function () {
      let res = null
      try {
        if (origNodeGetPreviewProps) res = origNodeGetPreviewProps.call(this)
      } catch (e) {}
      return (res && res.previewModeId) ? res : fallbackPreviewProps
    }
  }
} catch (e) {}

try {
  const IncrementalCacheMod = require('next/dist/server/lib/incremental-cache/index')
  if (IncrementalCacheMod && IncrementalCacheMod.IncrementalCache) {
    const OrigIncrementalCache = IncrementalCacheMod.IncrementalCache
    function PatchedIncrementalCache(options) {
      if (options && (!options.previewProps || !options.previewProps.previewModeId)) {
        options.previewProps = fallbackPreviewProps
      }
      return new OrigIncrementalCache(options)
    }
    PatchedIncrementalCache.prototype = OrigIncrementalCache.prototype
    IncrementalCacheMod.IncrementalCache = PatchedIncrementalCache
  }
} catch (e) {}

require('next')
const { startServer } = require('next/dist/server/lib/start-server')

if (
  Number.isNaN(keepAliveTimeout) ||
  !Number.isFinite(keepAliveTimeout) ||
  keepAliveTimeout < 0
) {
  keepAliveTimeout = undefined
}

startServer({
  dir,
  isDev: false,
  config: nextConfig,
  hostname,
  port: currentPort,
  allowRetry: false,
  keepAliveTimeout,
}).catch((err) => {
  console.error(err);
  process.exit(1);
});
