import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

const here = import.meta.dirname;
const replacements = [
  ['SoundProvider.tsx', /'\/sounds\//g, "'./sounds/"],
  ['CardImage.tsx', /`\/images\//g, '`./images/'],
  ['CardImage.tsx', /"\/images\//g, '"./images/'],
];
const seen = new Map();
const swaps = new Set();
const swapNames = ['gameExec', 'gameApi', 'useGameHint'];

function replaceRequired(code, file, pattern, replacement) {
  const matches = code.match(pattern)?.length ?? 0;
  if (matches > 0) seen.set(file + pattern.source, (seen.get(file + pattern.source) ?? 0) + matches);
  return code.replace(pattern, replacement);
}

export default {
  root: here,
  base: './',
  resolve: { dedupe: ['react', 'react-dom'] },
  build: { outDir: path.join(here, '../_site'), emptyOutDir: false },
  plugins: [
    tailwindcss(),
    react(),
    {
      name: 'local-game-adapters',
      enforce: 'pre',
      resolveId(source, importer) {
        if (!importer?.startsWith(path.join(here, 'go') + path.sep)) return null;
        for (const name of swapNames) {
          const pattern = name === 'gameApi' ? /\/api\/gameApi$/ : new RegExp(`/${name}$`);
          if (pattern.test(source)) {
            swaps.add(name);
            return path.join(here, `${name}.ts`);
          }
        }
        return null;
      },
      transform(code, id) {
        const filename = path.basename(id.split('?')[0]);
        if (!id.startsWith(path.join(here, 'go') + path.sep)) return null;
        let output = code;
        for (const [file, pattern, replacement] of replacements) {
          if (filename === file) output = replaceRequired(output, file, pattern, replacement);
        }
        return output === code ? null : { code: output, map: null };
      },
      buildStart() {
        seen.clear();
        swaps.clear();
      },
      buildEnd(error) {
        if (error) return;
        const missingSwaps = swapNames.filter((name) => !swaps.has(name));
        const missingPaths = replacements.filter(([file, pattern]) => (seen.get(file + pattern.source) ?? 0) === 0);
        if (missingSwaps.length || missingPaths.length) {
          this.error(`Required Vite replacements did not match: ${[...missingSwaps, ...missingPaths.map(([file]) => file)].join(', ')}`);
        }
      },
    },
  ],
};
