import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['lib/**/*.test.js', 'services/**/*.test.js', 'hooks/**/*.test.js'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: [
        'lib/format.js',
        'lib/token.js',
        'lib/apiClient.js',
        'lib/checkoutIdempotency.js',
        'lib/guestCart.js',
        'lib/dashboardCache.js',
        'lib/analytics.js',
        'services/paymentService.js',
        'services/cartService.js',
        'services/authService.js',
        'services/orderService.js'
      ],
      exclude: ['**/*.test.js'],
      thresholds: {
        lines: 80,
        functions: 75,
        branches: 70,
        statements: 80
      }
    }
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.')
    }
  }
});
