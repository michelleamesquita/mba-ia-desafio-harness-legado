import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// A porta vem de WEB_PORT (definida pelo `npm run up` para cada cópia); 5173 é só o padrão.
export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.WEB_PORT || 5173),
    strictPort: true,
  },
})
