import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Writes a service worker that knows every built file, so the game works offline after one visit. */
function offline(): Plugin {
  let out = 'dist';
  return {
    name: 'offline',
    apply: 'build',
    configResolved(config) {
      out = join(config.root, config.build.outDir);
    },
    closeBundle() {
      const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? walk(path) : [path];
      });
      const files = walk(out).filter((f) => !f.endsWith('sw.js')).sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(readFileSync(f));
      const list = ['./', ...files.map((f) => `./${relative(out, f).replaceAll('\\', '/')}`).filter((f) => f !== './index.html')];
      const source = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8');
      writeFileSync(join(out, 'sw.js'), source.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(list)));
    },
  };
}

export default defineConfig({
  // Relative paths, so the build runs from any folder or static host.
  base: './',
  plugins: [offline()],
  build: { target: ['es2020', 'chrome87', 'safari15', 'firefox98', 'edge88'], chunkSizeWarningLimit: 800 },
});
