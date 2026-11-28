// Compila módulos de web/api/_lib (TypeScript) para uma pasta temporária e devolve a URL dela, para testar/rodar em Node puro.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function compileApi(files, name) {
  const out = new URL(`../.tmp/${name}/`, import.meta.url).pathname;
  rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true }); writeFileSync(out + 'package.json', '{"type":"module"}');
  execFileSync('web/node_modules/.bin/tsc', ['--ignoreConfig', ...files, '--outDir', out, '--module', 'nodenext', '--moduleResolution', 'nodenext',
    '--target', 'es2022', '--strict', '--skipLibCheck', '--lib', 'es2022,dom'], { stdio: 'inherit' });
  return { dir: out, url: (f) => pathToFileURL(out + f).href, clean: () => rmSync(out, { recursive: true, force: true }) };
}
