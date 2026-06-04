import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// base: './' 로 두면 GitHub Pages 등 어떤 경로에 올려도 동작합니다.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: '공룡 농구왕',
        short_name: '공룡농구',
        description: '온 가족이 함께하는 공룡 농구 게임! 각도를 맞춰 슛을 넣어보세요.',
        theme_color: '#ff8a3d',
        background_color: '#fdf3e7',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' }
        ]
      }
    })
  ]
})
