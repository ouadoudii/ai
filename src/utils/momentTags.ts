import type { FoodMoment } from '../types';
import { isLevelChoice } from './visualObservation';

/** Persisted optional metadata is untrusted. Only actual string array entries
 * are evidence of a tag. Do not coerce, trim, deduplicate or rewrite the row. */
export function readMomentTags(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((tag): tag is string => typeof tag === 'string') : [];
}

/** Missing tags are valid legacy data; other non-arrays or mixed arrays are not
 * reliable evidence that a source relation is absent. */
export function hasMalformedMomentTags(value: unknown): boolean {
  return value !== undefined && (!Array.isArray(value) || value.some(tag => typeof tag !== 'string'));
}

/** Presentation/request only. A durable meal must never be replaced with this
 * projection: the exact original bytes are needed for backup and write guards. */
export function momentTagsForView(moment: FoodMoment): FoodMoment {
  return hasMalformedMomentTags(moment.tags) ? { ...moment, tags: readMomentTags(moment.tags) } : moment;
}

/** Only a genuine string is note evidence. Whitespace and language are preserved. */
export function readMomentNote(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

export function hasMalformedMomentNote(value: unknown): boolean {
  return value !== undefined && typeof value !== 'string';
}

/** Presentation/request only; never use the projected row as a write preimage. */
export function momentMetadataForView(moment: FoodMoment): FoodMoment {
  const view = momentTagsForView(moment);
  if (!hasMalformedMomentNote(view.notes)) return view;
  const { notes: _opaqueNote, ...withoutNote } = view;
  return withoutNote;
}

/** An unrelated edit cannot replace an opaque legacy note. */
export function preserveMalformedMomentNote(edited: FoodMoment, original: FoodMoment): FoodMoment {
  return hasMalformedMomentNote(original.notes) ? { ...edited, notes: original.notes } : edited;
}

/** Neither meal editor changes tags. Preserve the original value or absence. */
export function preserveMomentTags(edited: FoodMoment, original: FoodMoment): FoodMoment {
  if (Object.prototype.hasOwnProperty.call(original, 'tags')) return { ...edited, tags: original.tags };
  const { tags: _unusedTags, ...withoutTags } = edited;
  return withoutTags as FoodMoment;
}

/** Signals a write that cannot safely resolve the meaning of legacy tags. */
export class AmbiguousMomentTags extends Error {}

/** Typed metadata conflict; existing persistence conflict handlers also apply. */
export class AmbiguousMomentNotes extends AmbiguousMomentTags {}

/** An opaque old visual hunger value is not a selectable answer. Nonvisual
 * meals retain their historical semantics. */
export function hasMalformedVisualMealHunger(moment: FoodMoment): boolean {
  return Boolean(moment.mealSelection) && Object.prototype.hasOwnProperty.call(moment, 'hungerLevel') &&
    moment.hungerLevel !== undefined && !isLevelChoice(moment.hungerLevel);
}

export class AmbiguousMomentHunger extends AmbiguousMomentTags {}

/** ID-addressed writes must not replace/remove a malformed sibling while
 * operating on a different row that happens to share its persisted ID. */
export function hasAmbiguousMomentIdentity(moments: readonly FoodMoment[], id: string): boolean {
  const matching = moments.filter(moment => moment.id === id);
  return matching.length > 1 && matching.some(moment => hasMalformedMomentTags(moment.tags) || hasMalformedMomentNote(moment.notes) || hasMalformedVisualMealHunger(moment));
}

export function assertMomentIdentityWritable(moments: readonly FoodMoment[], id: string): void {
  if (!hasAmbiguousMomentIdentity(moments, id)) return;
  if (moments.some(moment => moment.id === id && hasMalformedMomentNote(moment.notes))) throw new AmbiguousMomentNotes();
  if (moments.some(moment => moment.id === id && hasMalformedVisualMealHunger(moment))) throw new AmbiguousMomentHunger();
  throw new AmbiguousMomentTags();
}

/** Cloud merge is ID-keyed. Detect a dangerous duplicate within each snapshot
 * before deriving or publishing any result; a normal once-per-side match
 * remains the existing local-wins merge. */
export function assertMomentSnapshotWritable(moments: readonly FoodMoment[]): void {
  const counts = new Map<string, number>();
  const malformedIds = new Set<string>();
  for (const moment of moments) {
    counts.set(moment.id, (counts.get(moment.id) ?? 0) + 1);
    if (hasMalformedMomentTags(moment.tags) || hasMalformedMomentNote(moment.notes) || hasMalformedVisualMealHunger(moment)) malformedIds.add(moment.id);
  }
  for (const id of malformedIds) if ((counts.get(id) ?? 0) > 1) assertMomentIdentityWritable(moments, id);
}
