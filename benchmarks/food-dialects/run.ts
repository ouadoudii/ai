import { readFileSync } from 'node:fs';
import { loadFoodDialectDataset } from './dataset';
import { deterministicPrediction } from './deterministic';
import { readPredictionSnapshot } from './predictions';
import { scoreFixtures } from './score';

const { fixtures, fixtureSha256 } = loadFoodDialectDataset();
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== '--predictions')) throw new Error('Usage: [--predictions offline-snapshot.json]');
const offline = args.length ? readPredictionSnapshot(JSON.parse(readFileSync(args[1], 'utf8')), fixtureSha256, fixtures) : null;
process.stdout.write(JSON.stringify({
  version: 'rhythm-food-dialects-v1',
  fixtureSha256,
  datasetStatus: 'synthetic_author_unreviewed',
  evaluator: offline ? offline.evaluator : 'local-deterministic-extractor',
  predictionSource: offline ? 'offline-snapshot' : 'local-baseline',
  report: scoreFixtures(fixtures, offline ? c => offline.predictions.get(c.id)! : deterministicPrediction),
}, null, 2) + '\n');
