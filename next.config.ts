import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

const configuredOrigins = [
  process.env.APP_URL,
  process.env.NEXT_PUBLIC_SITE_URL,
  process.env.FIGMA_PUBLIC_URL,
]
  .map((raw) => {
    if (!raw) return null
    try {
      return new URL(raw)
    } catch {
      return null
    }
  })
  .filter((u): u is URL => u !== null)

const nextConfig: NextConfig = {
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  turbopack: {
    root: path.resolve(dirname),
  },
  output: 'standalone',
  images: {
    loader: 'custom',
    loaderFile: './figma-image-loader.ts',
  },
  // Don't block publishing or preview deploys on errors if the emitted JS is valid
  typescript: {
    ignoreBuildErrors: true,
  },
  // Allow Next.js 16 dev resources (/_next/static/chunks/*, etc.) to load
  // inside AI Studio's reverse-proxied preview iframe (*.run.app).
  allowedDevOrigins: [
    '**.run.app',
    '**.googleusercontent.com',
    '**.google.com',
    '127.0.0.1',
    ...configuredOrigins.map((u) => u.hostname),
  ],
  // Prerender source maps add ~100 MB per static build worker
  enablePrerenderSourceMaps: false,
  experimental: {
    // Caps static build workers (~250-380 MB each) to lower `next build` peak memory
    cpus: 2,
    serverActions: {
      allowedOrigins: [
        '**.run.app',
        '**.googleusercontent.com',
        'localhost:3000',
        ...configuredOrigins.map((u) => u.host),
      ],
    },
  },
  env: {
    NEXT_PUBLIC_SITE_URL:
      process.env.NEXT_PUBLIC_SITE_URL || process.env.APP_URL || process.env.FIGMA_PUBLIC_URL || '',
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
