/// <reference types="vitest/config" />
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages 배포 때는 BASE_PATH=/<저장소 이름>/ 로 빌드한다(.github/workflows/deploy.yml)
const base = process.env.BASE_PATH ?? '/'
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

/** 설정 화면에 버전과 함께 보여 줄 빌드 표시: 커밋 앞 7자리, git 이 없으면 dev */
function buildCommit(): string {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return 'dev'
  }
}

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_COMMIT__: JSON.stringify(buildCommit()),
    __APP_BUILT_AT__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      manifestFilename: 'manifest.json',
      // 아이콘 · 파비콘 · iOS 스플래시는 pwa-assets.config.ts 로 빌드 때 만든다
      pwaAssets: {
        config: true,
        overrideManifestIcons: true,
        injectThemeColor: false,
      },
      manifest: {
        id: base,
        name: '육아 타이쿤',
        short_name: '육아 타이쿤',
        description: '출산 직후부터 첫 돌까지 행정 · 접종 · 지원금 · 예약을 월별로 챙기는 체크리스트',
        lang: 'ko',
        dir: 'ltr',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        theme_color: '#FAF9F6',
        background_color: '#FAF9F6',
        categories: ['lifestyle', 'productivity', 'health'],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        // 스플래시 그림은 홈 화면에 추가할 때 iOS 가 한 번 받으므로 미리 캐시하지 않는다
        globIgnores: ['**/apple-splash-*'],
        cleanupOutdatedCaches: true,
        // injectRegister 가 false 면 플러그인이 autoUpdate 여도 이 둘을 켜 주지 않는다.
        // 빠지면 새 서비스 워커가 설치만 되고 대기해서 이미 설치한 기기가 옛 버전에 머문다(scripts/check-sw.mjs 가 확인)
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
  },
})
