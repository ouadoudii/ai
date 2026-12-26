import { describe, expect, it } from 'vitest';
import type { DailyCheckIn, FoodMoment } from '../../../src/types';
import { AmbiguousMomentTags, assertMomentIdentityWritable, hasAmbiguousMomentIdentity, hasMalformedMomentTags, momentTagsForView, preserveMomentTags, readMomentTags } from '../../../src/utils/momentTags';
import { localizeCheckInMoment } from '../../../src/utils/localizeCheckInMoment';
import { getCheckInSourceId, assertMomentSourceWritable, reconcileCheckInMoments, reconcileCheckInFromMomentEdit } from '../../../src/utils/checkInMomentState';
import { linkLegacyCheckInMeals } from '../../../src/utils/legacyCheckInMealLinks';
import { buildJournalBackup, serializeJournalBackup } from '../../../src/utils/journalBackup';
import { filterMoments } from '../../../src/utils/momentFilters';
import { mergeVoiceMoments } from '../../../src/utils/voiceJournalState';
import { applyVisualCheckIn, type VisualCheckInDelta } from '../../../src/utils/visualCheckIn';
import { repeatMeal } from '../../../src/utils/repeatMeal';
import { isPinnableMeal } from '../../../src/pinnedMeals';
import { deriveRecurringMealMemory } from '../../../src/recurringMealMemory';
import { deriveRecurringSocialCompanion } from '../../../src/recurringSocialCompanion';
import { derivePersonalMealRotation } from '../../../src/personalMealRotation';
import { deriveUsualMealTime } from '../../../src/usualMealTime';
import { deriveWeekdayMealShortcut } from '../../../src/weekdayMealShortcut';
import { summarizeMealOutcome } from '../../../src/utils/mealOutcomeEvidence';

const date = '2026-01-09';
const source: DailyCheckIn = { id: 'check-unique', date, time: '12:30', timeOfDay: 'midday', food: { mealTitle: 'Harira', category: 'lunch' }, wellbeing: {}, createdAt: 123 };
const row = (tags: unknown, props: Partial<FoodMoment> = {}): FoodMoment => ({
  id: 'owned-row', title: 'Harira', label: 'Meal', date, time: '12:30', category: 'lunch',
  location: '', imageUrl: '', createdAt: 123, tags: tags as string[], ...props,
});
const mixed = ['personal', { hidden: 'opaque-needle' }, null, 12, 'personal'];
const marker = 'source-checkin:check-unique';

describe('untrusted optional meal tags', () => {
  it.each([null, 'demo', { demo: true }, 12, [null], ['personal', 12]])('accepts raw history without treating malformed tags as strings: %j', (tags) => {
    const original = row(tags);
    const before = JSON.stringify(original);
    const projected = readMomentTags(tags);
    expect(hasMalformedMomentTags(tags)).toBe(true);
    expect(projected.every(value => typeof value === 'string')).toBe(true);
    expect(momentTagsForView(original).tags).toEqual(projected);
    expect(localizeCheckInMoment(original, 'ar').tags).toEqual(projected);
    expect(localizeCheckInMoment(original, 'en').tags).toEqual(projected);
    expect(JSON.stringify(original)).toBe(before);
  });

  it('keeps absent and valid original rows unchanged; strings retain order, whitespace and duplicates', () => {
    const omitted = row(undefined);
    delete (omitted as Partial<FoodMoment>).tags;
    const valid = row([' a ', 'b', ' a ']);
    expect(hasMalformedMomentTags(undefined)).toBe(false);
    expect(hasMalformedMomentTags(valid.tags)).toBe(false);
    expect(momentTagsForView(omitted)).toBe(omitted);
    expect(momentTagsForView(valid)).toBe(valid);
    expect(readMomentTags(valid.tags)).toEqual([' a ', 'b', ' a ']);
    expect(readMomentTags(mixed)).toEqual(['personal', 'personal']);
    expect(readMomentTags(readMomentTags(mixed))).toEqual(readMomentTags(mixed));
    expect(preserveMomentTags(row([]), omitted)).not.toHaveProperty('tags');
  });

  it('only genuine string array entries are search/source/demo evidence, not opaque scalar values', () => {
    const owned = row(mixed);
    const fakeDemo = row({ demo: true, source: marker }, { id: 'opaque-owned' });
    const textDemo = row('demo', { id: 'text-owned' });
    const demo = row([null, 'demo'], { id: 'actual-demo' });
    const linked = row([null, marker], { id: 'actual-source' });
    const raw = [owned, fakeDemo, textDemo, demo, linked];
    const before = JSON.stringify(raw);
    expect(getCheckInSourceId(fakeDemo)).toBeUndefined();
    expect(getCheckInSourceId(linked)).toBe(source.id);
    expect(filterMoments(raw, 'all', 'opaque-needle')).toEqual([]);
    expect(filterMoments(raw, 'all', 'personal')).toEqual([owned]);
    expect(filterMoments(raw, 'all', '12')).toEqual([]);
    expect(buildJournalBackup(raw, [], 'test').moments).toEqual([owned, fakeDemo, textDemo, linked]);
    expect(JSON.parse(serializeJournalBackup(buildJournalBackup(raw, [], 'test'))).moments[0].tags).toEqual(mixed);
    expect(isPinnableMeal(fakeDemo)).toBe(true);
    expect(isPinnableMeal(textDemo)).toBe(true);
    expect(isPinnableMeal(demo)).toBe(false);
    expect(JSON.stringify(raw)).toBe(before);
  });

  it('recurring/personal presentation consumers do not coerce or mutate mixed tags', () => {
    const meals = [2,3,4,5].map(i => row(i === 5 ? null : mixed, {id: 'real-'+i, date: '2026-01-0'+i, companions:'Family', eatingPace:'rushed', energyAfter:'sluggish', title:i === 2 ? 'Salad' : 'Harira'}));
    const before = JSON.stringify(meals);
    expect(deriveRecurringMealMemory(meals)[0]?.occurrenceCount).toBe(3);
    expect(deriveRecurringSocialCompanion(meals, 'lunch')?.count).toBe(4);
    expect(derivePersonalMealRotation(meals, 'lunch')?.title).toBe('Salad');
    expect(summarizeMealOutcome(meals, 'pace-energy')).toEqual({pairedMeals:4,targetMeals:4});
    expect(() => deriveUsualMealTime(meals, 'lunch')).not.toThrow();
    expect(() => deriveWeekdayMealShortcut(meals, '2026-01-12', 'lunch')).not.toThrow();
    expect(JSON.stringify(meals)).toBe(before);
  });

  it('keeps raw tags in unrelated edits and repeat creates its own independent tags', () => {
    const original = row(mixed);
    const edited = preserveMomentTags({...original, title:'Changed', tags:[]}, original);
    expect(edited.tags).toBe(original.tags);
    expect(edited.title).toBe('Changed');
    expect(repeatMeal(original, new Date(date+'T12:00:00Z')).tags).toEqual(['Repeated']);
    expect(repeatMeal(original).id).not.toBe(original.id);
    expect(JSON.stringify(original.tags)).toBe(JSON.stringify(mixed));
    const differentDay = {...source,date:'2026-01-01'};
    expect(() => assertMomentSourceWritable(original,[differentDay])).not.toThrow();
    expect(reconcileCheckInFromMomentEdit([differentDay],original,edited)).toEqual([differentDay]);
  });

  it('fails explicitly when a malformed target or competitor might have a linked-row side effect', () => {
    const mixedSource = row([null, marker]);
    const ambiguous = row({legacy:marker});
    for (const original of [mixedSource, ambiguous]) {
      const before = JSON.stringify([original, source]);
      expect(() => assertMomentSourceWritable(original,[source])).toThrow(AmbiguousMomentTags);
      expect(() => reconcileCheckInFromMomentEdit([source],original,{...original,title:'Changed'})).toThrow(AmbiguousMomentTags);
      expect(() => reconcileCheckInMoments([original],[source],date,'midday')).toThrow(AmbiguousMomentTags);
      expect(JSON.stringify([original, source])).toBe(before);
    }
    const independent = row(mixed, {id:'independent-row',date:'2026-01-01'});
    expect(reconcileCheckInMoments([independent,row([marker])],[source],date,'midday')).toEqual([independent]);
    expect(() => assertMomentSourceWritable(row([]),[source])).not.toThrow();
  });

  it('legacy migration never links a malformed row or a valid competing row, but preserves exact valid linking', () => {
    const malformed = row([null, marker]);
    const normal = row(['personal'],{id:'separate'});
    const rows = [malformed,normal];
    expect(linkLegacyCheckInMeals([malformed],[source])[0]).toBe(malformed);
    expect(linkLegacyCheckInMeals(rows,[source])).toBe(rows);
    expect(linkLegacyCheckInMeals([normal],[source])[0].tags).toEqual(['personal',marker]);
    expect(linkLegacyCheckInMeals([row(null)],[source])[0].tags).toBeNull();
  });

  it('does not rewrite duplicate IDs, even when only the valid row matches a legacy check-in', () => {
    const normal = row(['personal']);
    const malformed = row({opaque: marker}, {title:'Different meal',date:'2026-01-08',createdAt:456});
    const rows = [normal, malformed];
    const raw = JSON.stringify(rows);
    expect(linkLegacyCheckInMeals(rows,[source])).toBe(rows);
    expect(JSON.stringify(rows)).toBe(raw);
    expect(linkLegacyCheckInMeals([malformed,normal],[source])).toEqual([malformed,normal]);
    expect(linkLegacyCheckInMeals([normal],[source])[0].tags).toEqual(['personal',marker]);
    expect(linkLegacyCheckInMeals([normal,{...malformed,tags:['valid']}],[source])).toEqual([normal,{...malformed,tags:['valid']}]);
  });

  it('blocks only ID-addressed writes that include a malformed duplicate sibling', () => {
    const valid = row([marker],{mealSelection:{kind:'catalog',id:'shakshuka'}});
    const malformed = row({opaque: marker}, {title:'Different meal',date:'2026-01-08',createdAt:456});
    const rows = [valid, malformed];
    const raw = JSON.stringify(rows);
    expect(hasAmbiguousMomentIdentity(rows,valid.id)).toBe(true);
    expect(() => assertMomentIdentityWritable(rows,valid.id)).toThrow(AmbiguousMomentTags);
    expect(() => assertMomentIdentityWritable([...rows].reverse(),malformed.id)).toThrow(AmbiguousMomentTags);
    expect(() => reconcileCheckInMoments(rows,[source],date,'midday')).toThrow(AmbiguousMomentTags);
    expect(() => mergeVoiceMoments(rows,[row(['voice'])])).toThrow(AmbiguousMomentTags);
    const delta: VisualCheckInDelta={date,energyPhase:'midday',meal:{id:valid.id,hunger:3}};
    const now=new Date(date+'T12:00:00');
    expect(applyVisualCheckIn({moments:rows,checkIns:[]},delta,now)).toEqual({ok:false,reason:'changed'});
    expect(applyVisualCheckIn({moments:[malformed,valid],checkIns:[]},delta,now)).toEqual({ok:false,reason:'changed'});
    expect(applyVisualCheckIn({moments:[valid],checkIns:[]},delta,now)).toMatchObject({ok:true,data:{moments:[{hungerLevel:3,tags:[marker]}]}});
    expect(() => assertMomentIdentityWritable([malformed],malformed.id)).not.toThrow();
    expect(() => assertMomentIdentityWritable([valid,{...valid,tags:[]}],valid.id)).not.toThrow();
    expect(JSON.stringify(rows)).toBe(raw);
  });

  it('voice merge preserves malformed existing raw metadata rather than spreading or normalizing it', () => {
    const old = row(mixed, {notes:'Earlier'});
    const input = row(['voice'], {id:'new',notes:'New detail'});
    const [merged] = mergeVoiceMoments([old],[input]);
    expect(merged.id).toBe(old.id);
    expect(merged.notes).toBe('Earlier\nNew detail');
    expect(merged.tags).toBe(old.tags);
    expect(() => mergeVoiceMoments([old],[row({opaque:true})])).toThrow(AmbiguousMomentTags);
    expect(row('demo').tags).toBe('demo');
    expect(mergeVoiceMoments([row(['a'])],[row(['a','voice'])])[0].tags).toEqual(['a','voice']);
  });
});
