import { describe, expect, it } from 'vitest';
import { REGIONAL_DISHES } from '../../src/domain/regional-meal-atlas';

const fold = (alias: string) =>
  alias
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/ى/gu, 'ي')
    .replace(/ة/gu, 'ه')
    .toLowerCase();

describe('regional meal atlas', () => {
  it('covers the launch dishes with stable identifiers and Arabic display names', () => {
    expect(REGIONAL_DISHES.map(({ id, label }) => [id, label])).toEqual([
      ['tajine', 'طاجين'],
      ['couscous', 'كسكس'],
      ['kabsa', 'كبسة'],
      ['koshari', 'كشري'],
      ['mansaf', 'منسف'],
    ]);
    for (const dish of REGIONAL_DISHES) {
      expect(dish.variants.length).toBeGreaterThan(1);
      expect(dish.aliases).toContain(dish.label);
      for (const variant of dish.variants) {
        expect(variant.label).toMatch(/^[\p{Script=Arabic} ]+$/u);
        expect(variant.aliases).toContain(variant.label);
        expect(dish.aliases).not.toContain(variant.label);
      }
    }
  });

  it('requires specific phrases for named preparations without assigning components to bare dishes', () => {
    const choices = REGIONAL_DISHES.flatMap((dish) => dish.variants);
    const labelsByAlias = new Map(choices.flatMap(({ label, aliases }) => aliases.map((alias) => [alias, label])));
    expect(labelsByAlias.get('tajine djaj avec citron confit')).toBe('طاجين دجاج بالليمون المصير');
    expect(labelsByAlias.get('طاجين الدجاج بالزيتون')).toBe('طاجين دجاج بالزيتون');
    expect(labelsByAlias.get('couscous بالخضرة')).toBe('كسكس بالخضار');
    expect(labelsByAlias.get('kabsa بالدجاج')).toBe('كبسة دجاج');
    expect(labelsByAlias.get('koshari bel shatta')).toBe('كشري بالشطة');
    expect(labelsByAlias.get('koshary sandwich')).toBe('ساندويتش كشري');
    expect(labelsByAlias.get('mansaf with bulgur')).toBe('منسف بالبرغل');
    expect(labelsByAlias.get('منسف جميد')).toBe('منسف بالجميد');
    for (const dish of REGIONAL_DISHES) {
      for (const alias of dish.aliases) expect(labelsByAlias.get(alias)).toBeUndefined();
      expect(Object.keys(dish).sort()).toEqual(['aliases', 'id', 'label', 'variants']);
      for (const variant of dish.variants) expect(Object.keys(variant).sort()).toEqual(['aliases', 'label']);
    }
  });

  it('has no cross-label spelling collisions, ambiguous casserole alias, or broken whitespace', () => {
    const owners = new Map<string, string>();
    for (const dish of REGIONAL_DISHES) {
      for (const { label, aliases } of [dish, ...dish.variants]) {
        expect(new Set(aliases).size).toBe(aliases.length);
        for (const alias of aliases) {
          expect(alias).toBe(alias.trim());
          expect(alias).not.toMatch(/\s{2,}/u);
          const key = fold(alias);
          const owner = owners.get(key);
          if (owner) expect(owner, alias).toEqual(label);
          else owners.set(key, label);
        }
      }
    }
    expect(owners.has(fold('طاجن'))).toBe(false);
    expect(owners.has('tanjia')).toBe(false);
  });
});
