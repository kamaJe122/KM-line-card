import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // 規則測試要等 Emulator 回應，時間放寬一點
    testTimeout: 20000,
    fileParallelism: false,
  },
})
