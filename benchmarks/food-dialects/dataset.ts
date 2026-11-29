import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dialects, validateDataset } from './contract';

export function loadFoodDialectDataset() {
  const hash = createHash('sha256');
  const all: unknown[] = [];
  for (const dialect of dialects) {
    const filename = dialect + '.json';
    const bytes = readFileSync(new URL('./fixtures-v1/' + filename, import.meta.url));
    hash.update(filename + '\0');
    hash.update(bytes);
    const parsed: unknown = JSON.parse(bytes.toString('utf8'));
    if (!Array.isArray(parsed) || !parsed.every(row => row && row.dialect === dialect && row.provenance === 'synthetic_author_unreviewed')) {
      throw new Error('Invalid dataset partition: ' + filename);
    }
    all.push(...parsed);
  }
  return { fixtureSha256: hash.digest('hex'), fixtures: validateDataset(all) };
}
