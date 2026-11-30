import { expect, test } from 'vitest';
import { arabicGeneratedCopy, getMomentCategoryLabel } from '../../../src/utils/momentCardCopy';
import { voiceCopy } from '../../../src/utils/speechLanguage';

test('localizes generated meal category labels without guessing legacy enum values', () => {
  expect(getMomentCategoryLabel('lunch', 'ar')).toBe('غداء');
  expect(getMomentCategoryLabel('ancienne_catégorie', 'ar')).toBe('وجبة');
  expect(getMomentCategoryLabel('déjeuner', 'fr')).toBe('Repas');
});

test('omits untranslated system feedback but retains Arabic feedback with a Latin dish name', () => {
  expect(arabicGeneratedCopy('Moment erfasst: طاجين')).toBeUndefined();
  expect(arabicGeneratedCopy('Déjeuner')).toBeUndefined();
  expect(arabicGeneratedCopy(undefined)).toBeUndefined();
  expect(arabicGeneratedCopy({ text: "نص" })).toBeUndefined();
  expect(arabicGeneratedCopy('💬 سجّلت وجبة tajine')).toBe('💬 سجّلت وجبة tajine');
});

test('voice state labels are Arabic and do not assert where processing happens', () => {
  const copy = voiceCopy('ar');
  expect(copy.recording).toBe('التسجيل جارٍ');
  expect(copy.processing).toBe('جارٍ تحويل التسجيل إلى نص…');
});
