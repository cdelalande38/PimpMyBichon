import { defineConfig } from 'vitest/config';

// Tests unitaires : logique pure uniquement (routage, réglages, outils de contrôle).
// Les parcours et le rendu passent par Playwright (tests/e2e).
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    restoreMocks: true,
    // Les tests de géométrie et de simulation calculent jusqu'à 40 s sur une machine chargée, sans rien attendre.
    testTimeout: 60_000,
  },
});
