import createNextIntlPlugin from 'next-intl/plugin';
import { fileURLToPath } from 'node:url';

export default createNextIntlPlugin()({
  output: 'standalone',
  outputFileTracingRoot: fileURLToPath(new URL('../../', import.meta.url)),
});
