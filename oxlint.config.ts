import kamaalQualityConfig from '@kamaal111/kamaal-quality-config/oxlint';
import { defineConfig } from 'oxlint';

export default defineConfig({
  extends: [kamaalQualityConfig],
  ignorePatterns: ['.agents/**', '.codex/**', 'dist/**/*'],
});
