import { createRequire } from 'node:module'

export function launch() {
  const { chromium } = createRequire(import.meta.url)(process.env.DAYJAR_PLAYWRIGHT || 'playwright-core')
  return chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
}
