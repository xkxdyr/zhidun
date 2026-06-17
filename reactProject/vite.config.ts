import { defineConfig } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'


function figmaAssetResolver() {
  return {
    name: 'figma-asset-resolver',
    resolveId(id) {
      if (id.startsWith('figma:asset/')) {
        const filename = id.replace('figma:asset/', '')
        return path.resolve(__dirname, 'src/assets', filename)
      }
    },
  }
}

export default defineConfig({
  plugins: [
    figmaAssetResolver(),
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used – do not remove them
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      // Alias @ to the src directory
      '@': path.resolve(__dirname, './src'),
    },
  },

  // API 代理到 FastAPI 后端
  server: {
    port: 2300,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:2350',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://127.0.0.1:2350',
        changeOrigin: true,
      },
    },
  },

  // ── 构建优化 ──
  build: {
    // 现代浏览器目标，减少 polyfill 体积
    target: 'es2020',
    // 生产环境禁用 sourcemap
    sourcemap: false,
    // chunk 大小警告阈值（KB）
    chunkSizeWarningLimit: 800,
    // CSS 代码分割
    cssCodeSplit: true,
    // 资源内联阈值（4KB 以下内联为 base64）
    assetsInlineLimit: 4096,
    rollupOptions: {
      output: {
        // 手动分包策略：将稳定的大型依赖拆分为独立 chunk，提升浏览器缓存命中率
        manualChunks: {
          // React 核心（变化频率极低）
          'vendor-react': ['react', 'react-dom', 'react-router'],
          // MUI 组件库（体积大且稳定）
          'vendor-mui': ['@mui/material', '@mui/icons-material', '@emotion/react', '@emotion/styled'],
          // Radix UI 系列
          'vendor-radix': [
            '@radix-ui/react-accordion',
            '@radix-ui/react-dialog',
            '@radix-ui/react-dropdown-menu',
            '@radix-ui/react-popover',
            '@radix-ui/react-tabs',
            '@radix-ui/react-tooltip',
            '@radix-ui/react-select',
            '@radix-ui/react-avatar',
            '@radix-ui/react-checkbox',
            '@radix-ui/react-collapsible',
            '@radix-ui/react-label',
            '@radix-ui/react-progress',
            '@radix-ui/react-scroll-area',
            '@radix-ui/react-separator',
            '@radix-ui/react-slot',
            '@radix-ui/react-slider',
            '@radix-ui/react-switch',
            '@radix-ui/react-toggle',
            '@radix-ui/react-toggle-group',
            '@radix-ui/react-radio-group',
          ],
          // 图表库
          'vendor-charts': ['recharts'],
          // 拖拽库
          'vendor-dnd': ['react-dnd', 'react-dnd-html5-backend'],
          // 工具库
          'vendor-utils': ['clsx', 'class-variance-authority', 'tailwind-merge', 'date-fns'],
          // 图标库
          'vendor-icons': ['lucide-react'],
          // 动画库
          'vendor-motion': ['motion'],
          // 其他工具
          'vendor-others': [
            'canvas-confetti',
            'sonner',
            'react-hook-form',
            'embla-carousel-react',
            'react-day-picker',
            'react-popper',
            'react-slick',
            'cmdk',
          ],
        },
      },
    },
  },

  // File types to support raw imports. Never add .css, .tsx, or .ts files to this.
  assetsInclude: ['**/*.svg', '**/*.csv'],
})
