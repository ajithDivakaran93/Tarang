import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { loadEnv } from 'vite'

const projectId = process.env.TARANG_FIREBASE_PROJECT_ID
const approval = process.env.TARANG_HOSTING_LIVE_APPROVAL

if (!projectId || approval !== projectId) {
  console.error('Live Hosting deployment is blocked. Set TARANG_FIREBASE_PROJECT_ID and set TARANG_HOSTING_LIVE_APPROVAL to the same explicitly approved project ID.')
  process.exit(1)
}

const productionEnv = loadEnv('production', process.cwd(), '')
if (productionEnv.VITE_FIREBASE_PROJECT_ID !== projectId) {
  console.error('The production Firebase Web config does not match the explicitly approved live project.')
  process.exit(1)
}

function run(command, args) {
  const result = spawnSync(command, args, { cwd: process.cwd(), stdio: 'inherit', shell: false })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

run(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'hosting:build:production'])
run(resolve('node_modules', '.bin', process.platform === 'win32' ? 'firebase.cmd' : 'firebase'), [
  'deploy', '--only', 'hosting', '--project', projectId,
])
