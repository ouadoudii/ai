import { regionalExtractionInput, regionalDisplayItem } from '../src/domain/regional-meal-knowledge.js';

export type MealExtraction = {
  mealDetected: boolean;
  mealTitle: string;
  mealItems: string[];
  mealCategory: string;
  mealContext: string;
};

type FoodRule = {
  aliases: string[];
  label: string;
  preps?: Array<{ aliases: string[]; label: string }>;
  additions?: Array<{ aliases: string[]; label: string }>;
};

const FOOD_RULES: FoodRule[] = [
  { aliases: ['بيضات','بيضة','بيض','bayd','beyd','beid','egg','eggs','oeuf','oeufs','ei','eier','eiern'], label: 'بيض', preps: [
    { aliases: ['مسلوقين','مسلوقة','مسلوق','boiled','bouilli','bouillis','gekocht','gekochte','gekochtes','gekochten'], label: 'مسلوق' },
    { aliases: ['مقليين','مقلية','مقلي','fried','frit','frits','gebraten','spiegelei'], label: 'مقلي' },
    { aliases: ['أومليت','اومليت','omelette','omelet','omelett'], label: 'أومليت' },
  ] },
  { aliases: ['المسمن','مسمن','msemen','msemmen'], label: 'مسمن', additions: [
    { aliases: ['بالعسل','مع العسل','au miel','with honey'], label: 'بالعسل' },
    { aliases: ['بالجبن','مع الجبن','بالفرماج','مع الفرماج','au fromage','with cheese'], label: 'بالجبن' },
  ] },
  { aliases: ['أتاي','اتاي','atay'], label: 'أتاي', additions: [
    { aliases: ['بالنعناع','نعناع','à la menthe','mint'], label: 'بالنعناع' },
  ] },
  { aliases: ['شاي','shay','shai','tea','thé','the','tee'], label: 'شاي', additions: [
    { aliases: ['بالنعناع','نعناع','à la menthe','mint'], label: 'بالنعناع' },
    { aliases: ['بالحليب','مع الحليب','au lait','with milk','mit milch'], label: 'بالحليب' },
  ] },
  { aliases: ['قهوة','قهوا','qahwa','kahwa','9ahwa','coffee','café','cafe','kaffee'], label: 'قهوة', additions: [
    { aliases: ['بالحليب','مع الحليب','au lait','with milk','milk coffee','mit milch'], label: 'بالحليب' },
    { aliases: ['بلا سكر','بدون سكر','sans sucre','no sugar','ohne zucker'], label: 'بلا سكر' },
  ] },
  { aliases: ['الخبز','خبز','خبزة','الخبزة','خبيزة','الخبيزة','khobz','khobza','khbeza','khbiza','5obz','5obza','bread','pain','brot'], label: 'خبز', additions: [
    { aliases: ['بالجبن','مع الجبن','بالفرماج','مع الفرماج','فرماج','fromage','au fromage','with cheese','cheese','mit käse','mit kase'], label: 'بالجبن' },
    { aliases: ['بزيت الزيتون','مع زيت الزيتون','زيت الزيتون','huile d olive','olive oil','mit olivenöl','mit olivenol'], label: 'بزيت الزيتون' },
  ] },
  { aliases: ['حريرة','الحريرة','harira'], label: 'حريرة' },
  { aliases: ['كسكس','كوسكوس','couscous'], label: 'كسكس' },
  { aliases: ['طاجين','تاجين','tajine','tagine'], label: 'طاجين' },
  { aliases: ['شوربة','شربة','chorba','shorba','soupe','soup','suppe'], label: 'شوربة' },
  { aliases: ['دجاج','فراخ','جاج','djaj','djej','dajaj','chicken','poulet','hähnchen','hahnchen'], label: 'دجاج', preps: [
    { aliases: ['مشوي','مشوية','grilled','grillé','grille','gegrillt'], label: 'مشوي' },
    { aliases: ['مقلي','fried','frit','gebraten'], label: 'مقلي' },
  ] },
  { aliases: ['لحم','لحمة','lham','meat','viande','fleisch'], label: 'لحم', preps: [
    { aliases: ['مشوي','grilled','grillé','grille','gegrillt'], label: 'مشوي' },
  ] },
  { aliases: ['سمك','حوت','hout','7out','7ot','fish','poisson','fisch'], label: 'سمك', preps: [
    { aliases: ['مشوي','grilled','grillé','grille','gegrillt'], label: 'مشوي' },
    { aliases: ['مقلي','fried','frit','gebraten'], label: 'مقلي' },
  ] },
  { aliases: ['رز','أرز','ارز','roz','rouz','ruz','rice','riz','reis'], label: 'أرز' },
  { aliases: ['سلطة','salata','salad','salade','salat'], label: 'سلطة' },
  { aliases: ['بطاطا','بطاطس','batata','potato','potatoes','pomme de terre','pommes de terre','kartoffel','kartoffeln'], label: 'بطاطا', preps: [
    { aliases: ['مقلية','مقلي','fries','frites','fried','pommes','gebraten'], label: 'مقلية' },
    { aliases: ['مسلوقة','مسلوق','boiled','gekocht'], label: 'مسلوقة' },
  ] },
  { aliases: ['ياغورت','يوغورت','زبادي','yaourt','yogurt','joghurt'], label: 'ياغورت' },
  { aliases: ['حليب','hlib','halib','7lib','7ليب','milk','lait','milch'], label: 'حليب' },
  { aliases: ['ماء','الماء','water','eau','wasser'], label: 'ماء' },
  { aliases: ['تمر','تمور','tmar','dates','dattes','datteln'], label: 'تمر' },
  { aliases: ['تفاح','تفاحة','tfa7','apple','pomme','apfel'], label: 'تفاح' },
  { aliases: ['موز','موزة','banana','banane'], label: 'موز' },
  { aliases: ['برتقال','برتقالة','orange'], label: 'برتقال' },
  { aliases: ['جبن','جبنة','فرماج','fromage','cheese','käse','kase'], label: 'جبن' },
  { aliases: ['كرواسون','croissant'], label: 'كرواسون' },
  { aliases: ['ساندويتش','سندويتش','sandwich'], label: 'ساندويتش' },
  { aliases: ['بيتزا','pizza'], label: 'بيتزا' },
  { aliases: ['مكرونة','معكرونة','pasta','pâtes','pates','nudeln'], label: 'مكرونة' },
  { aliases: ['عدس','3dess','3des','adas','lentils','lentilles','linsen'], label: 'عدس' },
  { aliases: ['حمص','7omos','7ummus','hommos','hummus','chickpeas','pois chiches','kichererbsen'], label: 'حمص' },
];

const QUANTITIES = [
  'واحد','واحدة','وحدة','جوج','زوج','اثنين','اتنين','ثنين','ثلاث','ثلاثة','ثلاثه','أربع','اربعة','خمسة',
  'نص','نصف','شوية','قليل','كثير','كاس','كأس','كوب','فنجان','حبة','حبتين','قطعة','قطعتين',
  'one','two','three','four','half','cup','cups','glass','glasses','piece','pieces',
  'un','une','deux','trois','quatre','demi','verre','tasse','pièce','piece',
  'ein','eine','einen','einem','einer','eins','zwei','drei','vier','fünf','funf','halb','halbe','halben','tasse','tassen','glas','gläser','glaser','stück','stuck','stücke','stucke',
  '1','2','3','4','5','١','٢','٣','٤','٥','۱','۲','۳','۴','۵'
];

const QUANTITY_CONNECTORS = [
  'قطعة','قطع','حبة','حبات','كوب','اكواب','أكواب','كاس','كأس','كؤوس','فنجان','فناجين',
  'piece','pieces','cup','cups','glass','glasses',
  'pièce','piece','pièces','pieces','tasse','tasses','verre','verres',
  'stück','stuck','stücke','stucke','tasse','tassen','glas','gläser','glaser'
];

const NEGATIONS = [
  'ما كليتش','ماكلتش','ما اكلتش','ما أكلتش','ما كلتش','ما شربتش','مش كلت','مش أكلت','مش اكلت','مش شربت',
  'لم آكل','لم اكل','لم أشرب','لم اشرب','لم أذق','لم أتناول','ما أكلت','ما اكلت','ما شربت','ما تريقت','ما ترويقت','مو آكل','مو اكل','مو شارب','لا أكلت','لا شربت','لا تناولت',
  "didn't eat","did not eat","didn't drink","did not drink",'not eating','not drinking',
  "je n'ai pas mangé","je n ai pas mange","je n'ai pas bu","je n ai pas bu",'pas mangé','pas mange','pas bu'
];

const NEGATIVE_DETERMINERS = ['kein','keine','keinen','keinem','keiner','keines'];

const DIRECT_NEGATION_PREFIXES = [
  'بدون','بلا','من غير','من دون','لا',
  'no','without',
  'sans','pas de','pas du','pas des',
  'ohne'
];

const NEGATION_SCOPE_RESETS = [
  'ولكن','لكن','بس','غير',
  'but','however','instead',
  'mais','par contre','plutôt','plutot',
  'aber','jedoch','sondern'
];

const POSITIVE_CONSUMPTION_VERBS = [
  'كليت','كلت','اكلت','أكلت','شربت','خديت','خدت','فطرت','تريقت','تغديت','اتغديت','تعشيت','تناولت',
  'ate','drank','had','mange','mangé','bu'
];

function normalize(value: string): string {
  return value.toLowerCase().normalize('NFKD')
    .replace(/[\u064b-\u065f\u0670]/g, '').replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[،,.;:!?؟()\[\]{}"“”]/g, ' ').replace(/\s+/g, ' ').trim();
}

function tokenMatches(word: string, needle: string): boolean {
  if (word === needle) return true;
  if (!/^[\u0600-\u06ff]+$/.test(word) || !/^[\u0600-\u06ff]+$/.test(needle)) return false;

  const withoutConjunction = word.startsWith('و') ? word.slice(1) : word;
  if (withoutConjunction === needle) return true;

  const withoutArticle = withoutConjunction.startsWith('ال') ? withoutConjunction.slice(2) : withoutConjunction;
  const needleWithoutArticle = needle.startsWith('ال') ? needle.slice(2) : needle;
  return withoutArticle === needleWithoutArticle;
}

const CLAUSE_SEPARATOR = /(\.{2,}|[؛;!?؟\n]|(?<!\p{Nd})\.|\.(?!\p{Nd}))/u;
const PLANNED_MEAL_CUES = [
  // Egyptian and Levantine attached first-person future markers.
  /^و?[هح](?:اكل|ا?شرب)(?: |$)/u,
  /^و?(?:غادي|ناوي|ناويه|سوف|راح|رح|ودي|بدي|بغيت|ابغي|(?:بكره|بكرا|غدا) ممكن) (?:اكل|[نا]اكل|[نا]شرب|[نا]تناول|[نا]فطر|[نا]تغدي|[نا]تعشي|[نا]وجد|[نا]طيب|[نا]جرب|[نا]طلب)(?: |$)/u,
  /^و?س(?:اكل|اشرب|اتناول|اتغدي|اتعشي)(?: |$)/u,
  /^(?:will|going to) (?:eat|drink|have|cook|order)(?: |$)/u,
  /^(?:ghadi|ghdda) (?:nakol|nakoul|nchreb|nechreb|njreb)(?: |$)/u,
  /^je vais (?:manger|boire|commander)(?: |$)/u,
];
const MEAL_TIME_PREFIX = /^(?:و?(?:(?:ف|في)?(?:ال)?(?:فطور|غدا|غداء|عشا|عشاء)|بكره|بكرا|اليوم|دابا)|tomorrow|today|breakfast|lunch|dinner)$/u;
const NON_AFFIRMATIVE_PREFIX = new Set(['ما', 'وما', 'لم', 'ولم', 'مش', 'ومش', 'مو', 'ومو', 'لا', 'ولا', 'اذا', 'لو', 'not', 'pas']);

function isConsumptionVerb(word: string): boolean {
  return POSITIVE_CONSUMPTION_VERBS.some(verb => tokenMatches(word, normalize(verb)));
}

function withMealTimePrefix(words: string[], index: number): number {
  while (index > 0 && MEAL_TIME_PREFIX.test(words[index - 1])) index--;
  return index;
}

// Slice the original text so retained clauses keep their formatting and amounts.
export function withoutPlannedMeals(transcript: string): string {
  return transcript.split(CLAUSE_SEPARATOR).map(clause => {
    const tokens = [...clause.matchAll(/[\p{L}\p{M}\p{N}]+/gu)];
    const words = tokens.map(token => normalize(token[0]));
    let kept = '';
    let cursor = 0;
    let planning = false;

    for (const [index, word] of words.entries()) {
      const nextWords = words.slice(index, index + 4).join(' ');
      if (!planning && PLANNED_MEAL_CUES.some(cue => cue.test(nextWords))) {
        kept += clause.slice(cursor, tokens[withMealTimePrefix(words, index)].index);
        planning = true;
      } else if (planning && !NON_AFFIRMATIVE_PREFIX.has(words[index - 1]) && isConsumptionVerb(word)) {
        cursor = tokens[withMealTimePrefix(words, index)].index;
        kept += '، ';
        planning = false;
      }
    }
    return planning ? kept : kept + clause.slice(cursor);
  }).join('');
}

function findAliasIndex(words: string[], alias: string, start = 0): number {
  const aliasWords = normalize(alias).split(' ');
  for (let i = start; i <= words.length - aliasWords.length; i += 1) {
    if (aliasWords.every((part, offset) => offset === 0 ? tokenMatches(words[i + offset], part) : words[i + offset] === part)) return i;
  }
  return -1;
}

function includesAlias(normalized: string, alias: string): boolean {
  return findAliasIndex(normalized.split(' '), alias) >= 0;
}

function lastSequenceIndex(words: string[], phrase: string, allowArabicConjunction = false): number {
  const parts = normalize(phrase).split(' ');
  let last = -1;
  for (let i = 0; i <= words.length - parts.length; i += 1) {
    if (parts.every((part, offset) => words[i + offset] === part
      || (allowArabicConjunction && offset === 0 && /^[\u0600-\u06ff]+$/u.test(part)
        && words[i] === `و${part}`))) last = i;
  }
  return last;
}

function hasDirectNegationPrefix(words: string[], index: number): boolean {
  return DIRECT_NEGATION_PREFIXES.some((prefix) => {
    const parts = normalize(prefix).split(' ');
    if (index < parts.length) return false;
    return parts.every((part, offset) => words[index - parts.length + offset] === part);
  });
}

function isCoordinatedDenial(words: string[], index: number, clauseStart: number): boolean {
  const previousWord = words[index - 1];
  const coordinated = previousWord === 'ولا' || previousWord === 'و' || previousWord === 'او'
    || words[index].startsWith('و');
  if (!coordinated) return false;

  if (index === clauseStart + 1 && previousWord === 'ولا') return true;
  const denial = words.lastIndexOf('لا', index - 1);
  if (denial < clauseStart) return false;
  const between = words.slice(denial + 1, index);
  return !between.some(isConsumptionVerb)
    && !NEGATION_SCOPE_RESETS.some(reset => lastSequenceIndex(between, reset) >= 0);
}

function clauseStartFor(words: string[], index: number): number {
  return index > 0 ? words.lastIndexOf(';', index - 1) + 1 : 0;
}

function isNegated(words: string[], index: number): boolean {
  const clauseStart = clauseStartFor(words, index);
  if (index === clauseStart) return false;
  const previousWord = words[index - 1];
  if (NEGATIVE_DETERMINERS.includes(previousWord) || hasDirectNegationPrefix(words, index)
    || isCoordinatedDenial(words, index, clauseStart)) return true;

  const before = words.slice(clauseStart, index);
  let lastNegationStart = -1;
  let lastNegationEnd = -1;
  for (const negation of NEGATIONS) {
    // Arabic speech often attaches the conjunction to the negation marker (وما، ولم، ولا).
    const start = lastSequenceIndex(before, negation, true);
    if (start >= lastNegationStart) {
      lastNegationStart = start;
      lastNegationEnd = start < 0 ? -1 : start + normalize(negation).split(' ').length - 1;
    }
  }
  if (lastNegationStart < 0) return false;

  let lastScopeReset = -1;
  for (const reset of NEGATION_SCOPE_RESETS) {
    lastScopeReset = Math.max(lastScopeReset, lastSequenceIndex(before, reset));
  }
  if (lastScopeReset > lastNegationEnd) return false;

  let lastPositiveVerb = -1;
  for (let i = lastNegationEnd + 1; i < before.length; i += 1) {
    if (isConsumptionVerb(before[i])) lastPositiveVerb = i;
  }
  return lastPositiveVerb < 0;
}

// If a note explicitly rejects or plans a meal, a provider guess alone is
// not evidence of consumption. Keep unfamiliar dishes when a positive verb
// supplies evidence even if the deterministic food vocabulary has no match.
export function hasExcludedMealWithoutAffirmation(transcript: string, withoutPlans: string): boolean {
  const clauses = withoutPlans.split(CLAUSE_SEPARATOR).map(clause => normalize(clause).split(' ').filter(Boolean));
  const hasDenial = clauses.some(words => NEGATIONS.some(negation => lastSequenceIndex(words, negation, true) >= 0));
  if (!hasDenial && withoutPlans === transcript) return false;
  return !clauses.some(words => words.some((word, index) => {
    if (!isConsumptionVerb(word) || NON_AFFIRMATIVE_PREFIX.has(words[index - 1]) || isNegated(words, index)) return false;
    const throughVerb = words.slice(0, index + 1);
    return !NEGATIONS.some(negation => {
      const end = lastSequenceIndex(throughVerb, negation, true);
      return end >= 0 && end + normalize(negation).split(' ').length === throughVerb.length;
    });
  }));
}

function firstConsumedMention(words: string[], inflectedWords: string[], aliases: string[]) {
  for (const alias of aliases) {
    const first = findAliasIndex(words, alias);
    let index = first;
    while (index >= 0) {
      if (!isNegated(words, index)) return { alias, index };
      index = findAliasIndex(words, alias, index + 1);
    }

    // A later denial can name a food that was consumed earlier with a
    // written accusative suffix, for example "أرزاً ... لا الأرز".
    if (first >= 0 && words !== inflectedWords) {
      const earlier = findAliasIndex(inflectedWords, alias);
      if (earlier >= 0 && earlier < first && !isNegated(words, earlier)) return { alias, index: earlier };
    }
  }
  return null;
}

function quantityFor(words: string[], index: number, rule: FoodRule): string | null {
  if (index <= 0) return null;

  const isQuantity = (value: string) => QUANTITIES.some((q) => normalize(q) === value);
  const immediate = words[index - 1];
  if (isQuantity(immediate)) return immediate;

  if (index > 1 && isQuantity(words[index - 2])) {
    const modifier = words[index - 1];
    const isPreparationModifier = rule.preps?.some((prep) => prep.aliases.some((candidate) => normalize(candidate) === modifier)) ?? false;
    const isQuantityConnector = QUANTITY_CONNECTORS.some((connector) => normalize(connector) === modifier);
    if (isPreparationModifier || isQuantityConnector) return words[index - 2];
  }

  return null;
}

function normalizeClockDigits(value: string): string {
  const arabicIndic = '٠١٢٣٤٥٦٧٨٩';
  const easternArabicIndic = '۰۱۲۳۴۵۶۷۸۹';
  return value.replace(/[٠-٩۰-۹]/g, (digit) => {
    const arabicIndex = arabicIndic.indexOf(digit);
    return String(arabicIndex >= 0 ? arabicIndex : easternArabicIndic.indexOf(digit));
  });
}

function detectMealCategoryFromClock(normalized: string): string {
  const clockText = normalizeClockDigits(normalized);
  const meridiemMatch = clockText.match(/(?:^|\s)(?:(?:at|الساعه)\s+)?(\d{1,2})(?:\s+(\d{2}))?\s*(am|pm|صباحا|صباح|مساء)(?:\s|$)/);

  let hour: number;
  let minute: number;
  if (meridiemMatch) {
    hour = Number(meridiemMatch[1]);
    minute = Number(meridiemMatch[2] || '0');
    const meridiem = meridiemMatch[3];
    if (!Number.isInteger(hour) || hour < 1 || hour > 12 || minute < 0 || minute > 59) return '';
    if ((meridiem === 'am' || meridiem === 'صباحا' || meridiem === 'صباح') && hour === 12) hour = 0;
    if ((meridiem === 'pm' || meridiem === 'مساء') && hour < 12) hour += 12;
  } else {
    const patterns = [
      /(?:^|\s)(?:um|at)\s+(\d{1,2})(?::(\d{2}))?\s*(?:uhr|h)?(?:\s|$)/,
      /(?:^|\s)a\u0300\s+(\d{1,2})(?::(\d{2}))?\s*h?(?:\s|$)/,
      /(?:^|\s)الساعه\s+(\d{1,2})(?::(\d{2}))?(?:\s|$)/,
    ];
    const match = patterns.map((pattern) => clockText.match(pattern)).find(Boolean);
    if (!match) return '';
    hour = Number(match[1]);
    minute = Number(match[2] || '0');
    if (!Number.isInteger(hour) || hour < 0 || hour > 23 || minute < 0 || minute > 59) return '';
  }

  if (hour >= 5 && hour < 11) return 'breakfast';
  if (hour >= 11 && hour < 16) return 'lunch';
  if (hour === 16) return 'snack';
  if (hour >= 17 || hour < 3) return 'dinner';
  return '';
}

function detectMealCategory(normalized: string): string {
  const breakfast = [
    'فطور','الفطور','فطار','فطرت','اتفطرت','تفطرت','ترويقة','ترويقه','ترويقت','تريقت','ريوق','الريوق','ريوك','الريوك',
    'ftour','fطور','fatoor','foutour','الصبح','الصباح','صباحا','morning','this morning','morgens','am morgen','heute morgen','frühstück','fruhstuck','ce matin','matin',
    'breakfast','petit déjeuner','petit dejeuner'
  ];
  const snack = [
    'سناك','وجبة خفيفة','العصر','بعد الظهر',
    'afternoon','this afternoon',
    'nachmittags','heute nachmittag',
    'après-midi','apres-midi','cet après-midi','cet apres-midi','goûter','gouter'
  ];
  const lunch = [
    'غداء','الغداء','غدا','غديت','تغديت','اتغديت','تغديت','ghda','ghada','lghda','الظهر','وقت الظهر','نص النهار','بنص النهار','الزوال',
    'noon','midday','at noon','mittags','heute mittag','mittagessen','midi','à midi','a midi','lunch','déjeuner','dejeuner'
  ];
  const dinner = [
    'عشاء','العشاء','عشا','عشيت','تعشيت','اتعشيت','3cha','3chaa','asha','بالليل','الليل','المساء','المسا',
    'evening','tonight','abends','heute abend','abendessen','ce soir','soir','dinner','dîner','diner'
  ];
  if (breakfast.some((v) => normalized.includes(normalize(v)))) return 'breakfast';
  if (snack.some((v) => normalized.includes(normalize(v)))) return 'snack';
  if (lunch.some((v) => normalized.includes(normalize(v)))) return 'lunch';
  if (dinner.some((v) => normalized.includes(normalize(v)))) return 'dinner';
  return detectMealCategoryFromClock(normalized);
}

function extractionWords(text: string): string[] {
  return text.split(CLAUSE_SEPARATOR).flatMap((clause, index) =>
    // Speech-to-text ellipses can mark a pause inside a correction rather
    // than a new meal clause. Keep the pause without resetting intent scope.
    index % 2 ? [/^\.{2,}$/.test(clause) ? '...' : ';'] : normalize(clause).split(' ').filter(Boolean));
}

export function extractMealItemsDeterministic(transcript: string): MealExtraction {
  const captureText = withoutPlannedMeals(transcript || '');
  const regional = regionalExtractionInput(captureText);
  const words = extractionWords(regional.unclaimed);
  const withoutAccusativeSuffix = regional.unclaimed
    .replace(/([\p{Script=Arabic}])(?:\u064bا|ا\u064b)(?![\p{L}\p{M}])/gu, '$1');
  const inflectedWords = withoutAccusativeSuffix === regional.unclaimed ? words : extractionWords(withoutAccusativeSuffix);

  let items: string[] = regional.meals.map(regionalDisplayItem);
  for (const rule of FOOD_RULES) {
    const mention = firstConsumedMention(words, inflectedWords, rule.aliases);
    if (!mention) continue;
    const { alias, index } = mention;
    const width = normalize(alias).split(' ').length;
    const clauseStart = clauseStartFor(words, index);
    const clauseEnd = words.indexOf(';', index);
    const context = words.slice(Math.max(clauseStart, index - 5),
      Math.min(clauseEnd === -1 ? words.length : clauseEnd, index + width + 5)).join(' ');
    const prep = rule.preps?.find((p) => p.aliases.some((a) => includesAlias(context, a)))?.label;
    const addition = rule.additions?.find((p) => p.aliases.some((a) => includesAlias(context, a)))?.label;
    const quantity = quantityFor(words, index, rule);
    const item = [quantity, rule.label, prep, addition].filter(Boolean).join(' ');
    if (item && !items.includes(item)) items.push(item);
  }

  items = [...new Set(items)];

  if (items.some((item) => item === 'قهوة بالحليب' || item === 'شاي بالحليب')) {
    items = items.filter((item) => item !== 'حليب');
  }
  if (items.some((item) => item === 'خبز بالجبن')) {
    items = items.filter((item) => item !== 'جبن');
  }

  return {
    mealDetected: items.length > 0,
    mealTitle: items.join(' · '),
    mealItems: items,
    mealCategory: detectMealCategory(normalize(captureText)),
    mealContext: items.length ? transcript.slice(0, 500) : '',
  };
}
