import { loadFoodDialectDataset } from '../../benchmarks/food-dialects/dataset';

const { fixtures } = loadFoodDialectDataset();

function transcriptFor(id: string) {
  const fixture = fixtures.find(candidate => candidate.id === id);
  if (!fixture) throw new Error('Benchmark fixture missing: ' + id);
  return fixture.text;
}

export const mealIntentCases = [
  { name: 'Egyptian attached future eating', transcript: 'هاكل خبز', items: [] },
  { name: 'Egyptian attached future drinking', transcript: 'هشرب قهوة', items: [] },
  { name: 'Levantine attached future regional dish', transcript: 'حآكل كبسة دجاج', items: [] },
  { name: 'Egyptian consumed breakfast before future drink', transcript: 'الفطور أكلت بيض وهشرب قهوة', items: ['بيض'], category: 'breakfast' },
  { name: 'Gulf first-person future eating is not consumption', transcript: 'راح آكل خبز', items: [] },
  { name: 'MSA first-person future eating is not consumption', transcript: 'سوف آكل بيض', items: [] },
  { name: 'Levantine regional future dish is not consumption', transcript: 'رح آكل كبسة دجاج', items: [] },
  { name: 'Arabic consumed breakfast survives attached future plan', transcript: 'فالفطور كليت جوج بيض وراح آكل خبز', items: ['جوج بيض'], category: 'breakfast' },
  { name: 'Arabic consumed lunch followed by attached wa-ma denial', transcript: 'الغداء أكلت خبز وما أكلت بيض', items: ['خبز'], category: 'lunch' },
  { name: 'Arabic consumed lunch followed by attached wa-la denial', transcript: 'الغداء أكلت خبز ولا أكلت بيض', items: ['خبز'], category: 'lunch' },
  { name: 'Arabic attached wa-la denial after earlier denial', transcript: 'ما أكلت بيض ولا أكلت خبز', items: [] },
  { name: 'Arabic affirmative verb after denial stays captured', transcript: 'الغداء ما أكلت بيض وأكلت خبز', items: ['خبز'], category: 'lunch' },
  { name: 'French future plan followed by denied eating', transcript: "je vais manger du pain mais je n'ai pas mangé des oeufs", items: [] },
  { name: 'French future plan followed by denied drinking', transcript: "je vais boire du thé mais je n'ai pas bu de café", items: [] },
  { name: 'French plan and denial followed by consumed Arabic dinner', transcript: "je vais manger du pain mais je n'ai pas mangé des oeufs puis تعشيت تفاح", items: ['تفاح'], category: 'dinner' },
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
  { name: 'denial in a previous sentence does not suppress a listed lunch', transcript: 'لم أتناول خبزاً. الغداء أرز وجبن', items: ['أرز', 'جبن'], category: 'lunch' },
  { name: 'denied preparation cannot label eggs consumed in a separate clause', transcript: 'لا بيض مقلي؛ فالفطور أكلت بيض.', items: ['بيض'], category: 'breakfast' },
  { name: 'keeps first-word food preparation before a later clause', transcript: 'بيض مسلوق؛ لا خبز في الفطور.', items: ['بيض مسلوق'], category: 'breakfast' },
  { name: 'a separate clause does not transfer quantity or an addition', transcript: 'جوج. العشاء خبز؛ بلا زيت الزيتون؛ بلا جبن.', items: ['خبز'], category: 'dinner' },
  { name: 'a pause preserves a correction within one meal clause', transcript: 'فالفطور بيضة مقلية... مسلوقة أقصد.', items: ['بيض مسلوق'], category: 'breakfast' },
  { name: 'quantity and punctuation in an affirmative mixed transcript', transcript: 'فالفطور j’ai mangé 2 eggs.', items: ['2 بيض'], category: 'breakfast' },
];
