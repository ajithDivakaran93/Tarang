import { loadEnv } from 'vite'

const mode = process.argv[2]
const expectedProjectId = process.argv[3] || process.env.TARANG_FIREBASE_PROJECT_ID

if (!mode) {
  console.error('Hosting environment validation requires a Vite mode.')
  process.exit(1)
}

const env = loadEnv(mode, process.cwd(), '')
const required = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
]
const missing = required.filter((key) => !env[key]?.trim())
const placeholderPattern = /(^|[-_])(tbd|placeholder)([-_]|$)|(?:development|staging|production)-(?:web-api-key|sender-id|app-id)/i
const placeholders = required.filter((key) => placeholderPattern.test(env[key] ?? ''))

if (missing.length || placeholders.length) {
  if (missing.length) console.error(`Missing ${mode} Firebase values: ${missing.join(', ')}`)
  if (placeholders.length) console.error(`Placeholder ${mode} Firebase values: ${placeholders.join(', ')}`)
  console.error(`Create an ignored .env.${mode}.local from the matching Firebase Web app config.`)
  process.exit(1)
}

if (env.VITE_USE_FIREBASE_EMULATORS !== 'false') {
  console.error(`VITE_USE_FIREBASE_EMULATORS must be exactly false for a deployable ${mode} Hosting build.`)
  process.exit(1)
}

if (expectedProjectId && env.VITE_FIREBASE_PROJECT_ID !== expectedProjectId) {
  console.error(`Firebase project mismatch: ${mode} build targets ${env.VITE_FIREBASE_PROJECT_ID}, expected ${expectedProjectId}.`)
  process.exit(1)
}

console.log(`Validated ${mode} Hosting environment for Firebase project ${env.VITE_FIREBASE_PROJECT_ID}; emulator connections are disabled.`)
