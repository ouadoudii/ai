import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import type {Plugin} from 'vite';

const digest = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');

export function offlineAppShell(): Plugin {
  return {
    name: 'rhythm-offline-app-shell',
    apply: 'build',
    writeBundle({dir}, bundle) {
      if (!dir) throw new Error('Offline app shell requires a build output directory');

      // The startup document and script are explicit. Only JS and CSS emitted by
      // this build can join them. Files copied from public/ are not in bundle.
      const files = [
        'index.html',
        'boot-recovery.js',
        ...Object.keys(bundle).filter(file => /^assets\/[\w-]+\.(?:js|css)$/.test(file)).sort(),
      ];
      const manifest = JSON.stringify(files.map(file => [`/${file}`, digest(readFileSync(join(dir, file)))]));
      const worker = readFileSync(new URL('./offline-app-shell.worker.js', import.meta.url), 'utf8');
      const version = digest(worker + manifest);
      writeFileSync(join(dir, 'rhythm-offline.js'), `${worker}\nstartOfflineAppShell(self, "${version}", ${manifest});\n`);
    },
  };
}
