import { mealSlots, normalize, type Fixture, type Prediction } from './contract';

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
function only(value: Record<string, unknown>, keys: string[]) {
  return Object.keys(value).every(key => keys.includes(key));
}
function fail(area: string): never { throw new Error('Invalid prediction snapshot: ' + area); }

export function readPredictionSnapshot(input: unknown, expectedDigest: string, cases: Fixture[]) {
  if (!record(input) || !only(input, ['version', 'fixtureSha256', 'evaluator', 'predictions'])
    || input.version !== 'rhythm-food-dialects-v1' || input.fixtureSha256 !== expectedDigest
    || typeof input.evaluator !== 'string' || !/^[a-z0-9][a-z0-9_.-]{0,63}$/u.test(input.evaluator)
    || !Array.isArray(input.predictions) || input.predictions.length !== cases.length) fail('metadata or row count');
  const allowed = new Set(cases.map(c => c.id));
  const predictions = new Map<string, Prediction>();
  for (const row of input.predictions) {
    if (!record(row) || !only(row, ['id', 'slots', 'confidence', 'inputPreserved']) || typeof row.id !== 'string'
      || !allowed.has(row.id) || predictions.has(row.id) || !Array.isArray(row.slots)
      || row.slots.length > 12 || (row.confidence !== undefined && (typeof row.confidence !== 'string' || !['high', 'low', 'abstain'].includes(row.confidence)))
      || (row.inputPreserved !== undefined && typeof row.inputPreserved !== 'boolean')) fail('row shape, ID or confidence');
    for (const slot of row.slots) {
      if (!record(slot) || !only(slot, ['slot', 'foods']) || !mealSlots.some(s => s === slot.slot)
        || !Array.isArray(slot.foods) || !slot.foods.length || slot.foods.length > 25) fail('meal slot');
      for (const item of slot.foods) {
        if (!record(item) || !only(item, ['food', 'quantity']) || typeof item.food !== 'string'
          || item.food.length > 120 || !normalize(item.food)) fail('food');
        if (item.quantity !== undefined) {
          const q = item.quantity;
          if (!record(q) || !only(q, ['value', 'unit']) || typeof q.value !== 'number'
            || !Number.isFinite(q.value) || q.value <= 0 || typeof q.unit !== 'string'
            || q.unit.length > 30 || !/^[a-z]+(?:_[a-z]+)*$/u.test(q.unit)) fail('quantity');
        }
      }
    }
    const { id, ...prediction } = row;
    predictions.set(id, prediction as Prediction);
  }
  return { evaluator: input.evaluator, predictions };
}
