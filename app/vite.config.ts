import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['src/testes/medidas.ts'],
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    // "threads" em vez do padrão "forks": os testes rodam sem abrir processo filho, o que
    // também faz a bateria funcionar em ambiente restrito (sem canal nomeado do Windows).
    pool: 'threads',
    // Um teste lê as cores do estilo.css; por padrão, o Vitest o entregaria vazio.
    css: { include: /estilo\.css\?raw/ }
  }
});
