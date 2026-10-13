import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { loadEnv } from 'vite'

const mode = process.argv[2]
const expectedProjectId = process.argv[3] || process.env.TARANG_FIREBASE_PROJECT_ID

if (!mode) {
  console.error('Hosting build verification requires a Vite mode.')
  process.exit(1)
}

const hostingConfig = JSON.parse(readFileSync('firebase.json', 'utf8')).hosting
const indexHtml = readFileSync(join('dist', 'index.html'), 'utf8')
const env = loadEnv(mode, process.cwd(), '')

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function collectFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    return entry.isDirectory() ? collectFiles(path) : [path]
  })
}

assert(hostingConfig?.public === 'dist', 'Firebase Hosting public directory must be dist.')
assert(hostingConfig.rewrites?.some((rewrite) => rewrite.source === '**' && rewrite.destination === '/index.html'), 'Missing SPA fallback rewrite.')
assert(hostingConfig.headers?.some((rule) => rule.source === '**' && rule.headers?.some((header) => header.key === 'Cache-Control' && header.value.includes('no-store'))), 'Missing no-cache SPA shell policy.')
assert(hostingConfig.headers?.some((rule) => rule.source === '/assets/**' && rule.headers?.some((header) => header.key === 'Cache-Control' && header.value.includes('immutable'))), 'Missing immutable hashed-asset policy.')
assert(indexHtml.includes('<div id="root"></div>'), 'dist/index.html is not the expected React SPA shell.')
assert(indexHtml.includes('/assets/'), 'dist/index.html does not reference Vite hashed assets.')

const deployableFiles = collectFiles('dist').filter((file) => /\.(?:html|js|css)$/.test(file))
const deployableText = deployableFiles.map((file) => readFileSync(file, 'utf8')).join('\n')
const forbiddenPatterns = [
  /TBD_(?:DEVELOPMENT|STAGING|PRODUCTION|PREVIEW)/i,
  /(?:development|staging|production)-(?:web-api-key|sender-id|app-id)/i,
  /127\.0\.0\.1:(?:8080|9099|9199)/,
  /localhost:(?:8080|9099|9199)/,
]

for (const pattern of forbiddenPatterns) {
  assert(!pattern.test(deployableText), `Deployable output contains forbidden value matching ${pattern}.`)
}
assert(deployableText.includes(expectedProjectId || env.VITE_FIREBASE_PROJECT_ID), 'Deployable output does not contain the expected Firebase project ID.')

const deepLinks = ['/login', '/profile', '/participant', '/admin', '/admin/editions', '/admin/companies']
console.log(`Verified dist/index.html, Firebase cache policy and SPA fallback coverage for: ${deepLinks.join(', ')}`)
