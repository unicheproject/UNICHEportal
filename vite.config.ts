import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { buildRuntimeConfig, readPort, renderConfigScript } from './src/lib/devServerConfig'

const ROOT = fileURLToPath(new URL('.', import.meta.url))

/** Serves /config.js from env, the job docker/docker-entrypoint.sh does in the container. */
function runtimeConfigPlugin(script: string): Plugin {
  const serve = (_req: unknown, res: { setHeader(k: string, v: string): void; end(body: string): void }) => {
    res.setHeader('Content-Type', 'text/javascript; charset=utf-8')
    // Never cached, so a changed .env takes effect on the next reload after a restart.
    res.setHeader('Cache-Control', 'no-store')
    res.end(script)
  }
  return {
    name: 'uniche-runtime-config',
    configureServer: (server) => void server.middlewares.use('/config.js', serve),
    configurePreviewServer: (server) => void server.middlewares.use('/config.js', serve),
  }
}

export default defineConfig(({ command, mode }) => {
  const shared = {
    plugins: [vue()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  }

  // `vite build` needs neither a port nor /config.js: the container writes /config.js at start.
  if (command === 'build') return shared

  // Variables from .env; variables already set in the shell win over the file.
  const env = loadEnv(mode, ROOT, '')
  const script = renderConfigScript(buildRuntimeConfig(env))

  return {
    ...shared,
    plugins: [...shared.plugins, runtimeConfigPlugin(script)],
    server: {
      port: readPort(env, 'FRONTEND_PORT', 'Set it in .env (see .env.example).'),
      // Fail instead of silently moving to the next free port: the IdP and Catalogue only accept known origins.
      strictPort: true,
      // Loopback only: the dev server is not exposed to the network.
      host: '127.0.0.1',
    },
  }
})
