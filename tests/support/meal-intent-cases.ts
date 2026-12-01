import { loadFoodDialectDataset } from '../../benchmarks/food-dialects/dataset';

const { fixtures } = loadFoodDialectDataset();

function transcriptFor(id: string) {
  const fixture = fixtures.find(candidate => candidate.id === id);
  if (!fixture) throw new Error('Benchmark fixture missing: ' + id);
  return fixture.text;
}

export const mealIntentCases = [
  { name: 'Gulf denial of both breakfast foods', transcript: transcriptFor('gulf_saudi-053'), items: [] },
  { name: 'Levantine denial followed by consumed rice', transcript: transcriptFor('levantine-048'), items: ['أرز'], category: 'lunch' },
  { name: 'Darija future plan with no meal to log', transcript: transcriptFor('moroccan-078'), items: [] },
  { name: 'plan followed by denied food', transcript: 'غادي ناكل خبز وما أكلت بيض', items: [] },
  { name: 'plan and denial followed by consumed food', transcript: 'غادي ناكل خبز وما أكلت بيض ولكن تعشيت جوج تفاح', items: ['جوج تفاح'], category: 'dinner' },
  { name: 'Darija affirmative snack', transcript: transcriptFor('moroccan-017'), items: ['تفاح'], category: 'snack' },
  { name: 'consumed breakfast followed by a regional meal plan', transcript: 'فالفطور شربت كاس أتاي وغادي نتغدى كبسة دجاج.', items: ['كاس أتاي'], category: 'breakfast' },
  { name: 'planned bread followed by bread actually eaten', transcript: 'غادي ناكل خبز، ولكن فالفطور كليت جوج خبز.', items: ['جوج خبز'], category: 'breakfast' },
  { name: 'planned bread followed inline by a consumed dinner', transcript: 'فالغدا غادي ناكل خبز وتعشيت جوج بيض.', items: ['جوج بيض'], category: 'dinner' },
  { name: 'coordinated denial followed by the same food actually eaten', transcript: 'لا خبز وبيض؛ فالغدا كليت جوج خبز.', items: ['جوج خبز'], category: 'lunch' },
  { name: 'earlier consumed rice followed by a separate dinner denial', transcript: transcriptFor('msa-078'), items: ['أرز', 'جبن'], category: 'lunch' },
  { name: 'quantity and punctuation in an affirmative mixed transcript', transcript: 'فالفطور j’ai mangé 2 eggs.', items: ['2 بيض'], category: 'breakfast' },
];
