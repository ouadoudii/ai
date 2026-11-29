export type RegionalPortion = {
  status: 'explicit' | 'uncertain' | 'missing';
  /** A verbatim slice of the original note; never translated or reconstituted. */
  text?: string;
  value?: number;
  /** A normalized household/physical unit. No weight or energy is inferred. */
  unit?: string;
};

type Token = { key: string; start: number; end: number };
type Unit = { unit: string; count?: number };
type Reading = { next: number; status: 'explicit' | 'uncertain'; value?: number; unit?: string };
const MISSING: RegionalPortion = { status: 'missing' };

const norm = (s: string) => s.normalize('NFKC').toLowerCase()
  .replace(/\u0640|[\u064b-\u065f]|\u0670/gu, '').replace(/[أإآٱ]/gu, 'ا')
  .replace(/ى/gu, 'ي').replace(/’/gu, "'")
  .replace(/[٠-٩]/gu, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
  .replace(/[۰-۹]/gu, c => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/٫/gu, '.');
const keys = (list: string) => new Set(list.split('|').map(norm));
const numbers = new Map<string, number>();
function numberWords(value: number, terms: string) {
  for (const key of keys(terms)) numbers.set(key, value);
}
numberWords(1, 'واحد|واحدة|وحده|وحدة|one|un|une|wahed|wa7ed|wa7da');
numberWords(2, 'جوج|زوج|اتنين|اثنين|اثنان|ثنتين|تنتين|ثنين|two|deux|jouj|joj|jooj|etnein|etnen|tneen');
numberWords(3, 'ثلاث|ثلاثة|تلات|تلاتة|ثلاثه|three|trois|tlata|tleta|talata');
numberWords(4, 'أربع|أربعة|اربعه|four|quatre|rb3a|reb3a');
numberWords(5, 'خمس|خمسة|خمسه|five|cinq|khamsa');
numberWords(0.5, 'نص|نصف|بنص|بنصف|half|demi|demie|نصه|نصفه|nos|noss|ness|ns|nsef|nesf|moitié|moitie|½');
numberWords(0.25, 'ربع|بالربع|quarter|quart|rob3|rb3|rebe3|¼');
numberWords(0.75, '¾');
numberWords(1 / 3, 'ثلث|تلت|third|tiers|⅓');
numberWords(2 / 3, '⅔');

const units = new Map<string, Unit>();
function unitWords(unit: string, words: string, count?: number) {
  for (const word of keys(words)) units.set(word, count === undefined ? { unit } : { unit, count });
}
unitWords('plate', 'صحن|طبق|طبسيل|تبسيل|طبسيله|plate|plat|assiette|tbsil|tabsi|tabssil', 1);
unitWords('plate', 'صحنين|صحنان|طبقين|طبقان|طبسيلين', 2);
unitWords('plate', 'صحون|أطباق|طباسل|plates|plats|assiettes');
unitWords('bowl', 'زلافة|زليفة|زلافه|زليفه|وعاء|bol|bowl|zlafa|zlifa', 1);
unitWords('bowl', 'زلافتين|زليفتين|وعاءين|وعاءان', 2);
unitWords('bowl', 'زلايف|زلايفات|أوعية|bols|bowls');
unitWords('cup', 'كاس|كأس|كوب|كباية|كبايه|cup|tasse|kas|kaas|kass|kassé', 1);
unitWords('cup', 'كاسين|كأسين|كأسان|كوبين|كوبان|كبايتين', 2);
unitWords('cup', 'كاسات|كؤوس|أكواب|كوبايات|cups|tasses');
unitWords('glass', 'verre|glass', 1);
unitWords('glass', 'verres|glasses');
unitWords('finjan', 'فنجان|finjan|fenjan', 1);
unitWords('finjan', 'فنجانين|فنجانان', 2);
unitWords('finjan', 'فناجين');
unitWords('spoon', 'معلقة|ملعقة|معلقه|ملعقه|spoon|cuillère|cuillere|m3l9a|m3lqa|ma3la2a', 1);
unitWords('spoon', 'معلقتين|ملعقتين|ملعقتان', 2);
unitWords('spoon', 'معالق|ملاعق|spoons|cuillères|cuilleres');
unitWords('tablespoon', 'tbsp|tablespoon', 1);
unitWords('tablespoon', 'tablespoons');
unitWords('teaspoon', 'tsp|teaspoon', 1);
unitWords('teaspoon', 'teaspoons');
unitWords('piece', 'حبة|حبه|قطعة|قطعه|piece|pièce|7abba|7aba|9et3a', 1);
unitWords('piece', 'حبتين|حبتان|قطعتين|قطعتان', 2);
unitWords('piece', 'حبات|قطع|pieces|pièces');
unitWords('slice', 'شريحة|شريحه|slice|tranche', 1);
unitWords('slice', 'شريحتين|شريحتان', 2);
unitWords('slice', 'شرائح|slices|tranches');
unitWords('handful', 'حفنة|حفنه|handful|poignée|poignee', 1);
unitWords('handful', 'حفنتين|حفنتان', 2);
unitWords('handful', 'حفنات|handfuls|poignées|poignees');
unitWords('ladle', 'مغرفة|مغرفه|ladle|louche', 1);
unitWords('ladle', 'مغرفتين|مغرفتان', 2);
unitWords('ladle', 'مغارف|ladles|louches');
unitWords('serving', 'حصة|حصه|وجبة|وجبه|portion|serving|part', 1);
unitWords('serving', 'حصتين|حصتان|وجبتين|وجبتان', 2);
unitWords('serving', 'حصص|وجبات|portions|servings|parts');
unitWords('gram', 'غ|غم|غرام|جرام|غراما|جراما|غرامات|جرامات|g|gram|grams|gramme|grammes');
unitWords('kilogram', 'كغ|كيلو|كيلوغرام|كيلوجرام|كيلوغراما|kg|kilo|kilos|kilogram|kilograms|kilogramme|kilogrammes');
unitWords('milliliter', 'مل|مليلتر|ميليلتر|ml|milliliter|milliliters|millilitre|millilitres');
unitWords('liter', 'لتر|ليتر|l|liter|liters|litre|litres');

const small = keys('صغير|صغيرة|صغيره|صغار|sghir|sghira|small|little|petit|petite');
const large = keys('كبير|كبيرة|كبيره|كبار|kbir|kbira|large|big|grand|grande');
const otherSizes = keys('وسط|متوسط|متوسطة|متوسطه|عادي|عادية|كاملا|كامل|كاملة|كامله|full|whole|regular|medium|moyen|moyenne|entier|entière|entiere');
const vague = keys('شوية|شوي|قليلا|قليل|قليلة|بعض|بزاف|كثير|كثيرا|شويّة|chwia|chwiya|shwaya|shway|chouia|some|beaucoup|peu');
const connectors = keys("ديال|د|من|of|de|du|des|d'|dial|dyal|men|min|ta3");
const articles = keys('a|an|the|le|la|les');
const negatives = keys("ماشي|مو|مب|مش|موش|بدون|بلا|غيرش|not|no|pas|without|sans|لا|machi|mashi|mouch|mesh|mish");
const approximations = keys('تقريبا|تقريباً|حوالي|قرابة|يمكن|يمكنني|شي|environ|approximativement|presque|vers|about|around|roughly|maybe|approximately');
const ranges = keys('أو|ولا|الى|إلى|حتى|or|ou|to|à|a|-|–|—');
const suffixLinks = keys('الكمية|كمية|وزنها|وزنه|وزن|قدها|قده|حجمها|حجمه|كانت|كان|amount|weighing|weighed|poids|pesait');
const uncertaintyLinks = keys('بس|لكن|ولكن|but|mais|lakin|walakin');
const suffixStops = keys('،|,|.|؛|;|!|؟|?|)|]|ثم|بعد|بعدها|بس|فقط|وبعدها|وعقب|مع|بدون|بلا|and|with|without|then|but|et|avec|sans|puis|mais|only|just|seulement');
const clockLeft = keys('ساعة|الساعة|الساعه|على|عند|تمام|at|um|vers|à');
const unknownPhrases = [
  'ما عارفش شحال', 'ماعرفتش شحال', 'ما عرفتش شحال', 'ماعقلتش شحال', 'ما عقلتش شحال', 'مابقيتش عاقل شحال', 'ما بقيتش عاقل شحال',
  'ما عارفش', 'ما عرفتش', 'ما عارف', 'لا أعرف', 'لا اعرف', 'ما اعرف', 'ما أدري', 'مادري', 'مدري', 'ما دريت', 'ما بعرف', 'مابعرف',
  'مش عارف', 'مش فاكر', 'ماني متأكد', 'مش متأكد', 'مو متأكد', 'ما متأكدش', 'لا أتذكر', 'ما قست', 'ما قستش', 'ماقستش', 'ما وزنته', 'ما وزنتها',
  'ما وزنتش', 'بلا قياس', 'بدون قياس', 'غير محددة', 'غير محدد', 'غير معروف', 'غير معروفة', 'غير متأكد', 'الكمية مجهولة',
  'ma 3reftch ch7al', 'ma 3reftch', 'ma 3reft', 'ma 3raft', 'ma ba3ref', 'ma adri', 'madri', 'msh 3aref', 'mouch sûr',
  "i don't know how much", 'i do not know how much', "don't know how much", 'do not know how much', "i don't know", "don't know",
  'not sure how much', 'not sure', 'no idea how much', 'unknown amount', 'unspecified amount', 'unmeasured',
  'je ne sais pas combien', 'je sais pas combien', 'sais pas combien', 'je ne sais pas', 'je sais pas', 'pas mesuré', 'pas pese',
  'quantité inconnue', 'quantite inconnue', 'je ne connais pas la quantité',
].map(phrase => phrase.split(' ').map(norm)).sort((a, b) => b.length - a.length);
const numberPattern = /^[0-9]+(?:[.,][0-9]+)?(?:\/[0-9]+)?$/u;
const tokenRegexp = /[٠-٩۰-۹0-9]+(?::[٠-٩۰-۹0-9]{2}|(?:[.,٫][٠-٩۰-۹0-9]+)?(?:\/[٠-٩۰-۹0-9]+)?)|[¼½¾⅓⅔]|[\p{L}\p{M}][\p{L}\p{M}\p{Nd}]*(?:['’][\p{L}\p{M}\p{Nd}]+|['’])?|[^\s]/gu;

function tokenize(input: string): Token[] {
  return Array.from(input.matchAll(tokenRegexp), hit => ({
    key: norm(hit[0]), start: hit.index!, end: hit.index! + hit[0].length,
  }));
}

function valueOf(token: Token | undefined): number | undefined {
  if (!token) return;
  // NFKC changes vulgar fraction glyphs to Unicode fraction slash; accept both.
  const word = numbers.get(token.key);
  if (word !== undefined) return word;
  if (!numberPattern.test(token.key)) return;
  const [numerator, denominator] = token.key.replace(',', '.').split('/').map(Number);
  const value = denominator === undefined ? numerator : numerator / denominator;
  return Number.isFinite(value) && value > 0 ? value : undefined;
}
function unitAt(tokens: Token[], index: number) {
  const found = units.get(tokens[index]?.key);
  if (!found) return;
  const adj = tokens[index + 1]?.key;
  // Idiomatic spoon units remain household, never converted to mL.
  if (found.unit === 'spoon') {
    if (small.has(adj)) return { ...found, unit: 'teaspoon', next: index + 2 };
    if (large.has(adj)) return { ...found, unit: 'tablespoon', next: index + 2 };
    const prep = tokens[index + 1]?.key, end = tokens[index + 2]?.key;
    if ((prep === 'a' || prep === 'à') && (end === 'cafe' || end === 'café')) return { ...found, unit: 'teaspoon', next: index + 3 };
    if ((prep === 'a' || prep === 'à') && end === 'soupe') return { ...found, unit: 'tablespoon', next: index + 3 };
  }
  return { ...found, next: index + 1 };
}

function exact(tokens: Token[], start: number): Reading | undefined {
  let i = start;
  const first = tokens[i]?.key;
  if (!first) return;
  // Keep the negative sign attached to a numeric span visible to the caller.
  if ((first === '-' || first === '−') && valueOf(tokens[i + 1]) !== undefined) {
    const following = exact(tokens, i + 1);
    return following && { status: 'uncertain', next: following.next };
  }
  const secondValue = valueOf(tokens[i + 1]);
  if ((articles.has(first) || valueOf(tokens[i]) === 1) && secondValue !== undefined && secondValue < 1) {
    i++; // a half plate, un demi plat, one half plate
  } else if (articles.has(first)
    && (units.has(tokens[i + 1]?.key) || ((small.has(tokens[i + 1]?.key) || large.has(tokens[i + 1]?.key) || otherSizes.has(tokens[i + 1]?.key))
      && units.has(tokens[i + 2]?.key)))) {
    i++;
  }
  const initial = valueOf(tokens[i]);
  const entered = units.get(tokens[i]?.key);
  if (initial !== undefined) i++;
  if (initial === undefined && !entered && i === start) {
    if (small.has(first) || large.has(first) || otherSizes.has(first)) return { status: 'explicit', unit: 'serving', next: i + 1 };
    if (vague.has(first)) return { status: 'uncertain', next: i + 1 };
    return;
  }
  const beforeUnitSize = tokens[i]?.key;
  if ((small.has(beforeUnitSize) || large.has(beforeUnitSize) || otherSizes.has(beforeUnitSize)) && units.has(tokens[i + 1]?.key)) i++;
  const countPart = tokens[i]?.key;
  const fractionOf = initial !== undefined && initial < 1 && (countPart === 'of' || countPart === 'de');
  if (fractionOf || (initial !== undefined && initial < 1 && articles.has(countPart))) {
    let j = fractionOf ? i + 1 : i;
    if (articles.has(tokens[j]?.key) || tokens[j]?.key === 'un' || tokens[j]?.key === 'une') j++;
    if (units.has(tokens[j]?.key)) i = j;
  }
  const household = unitAt(tokens, i);
  if (household) i = household.next;
  let value = initial ?? household?.count;
  const kind = household?.unit ?? (value !== undefined && value < 1 ? 'serving' : 'piece');
  if (household && initial !== undefined && household.count && household.count > 1) {
    // Two counters governing one unit is contradictory, not a precise claim.
    return { status: 'uncertain', next: i };
  }
  // Arabic frequently places the stated count after its container: صحن واحد.
  const followingCount = valueOf(tokens[i]);
  if (household && initial === undefined && followingCount !== undefined) {
    i++;
    if (household.count && household.count > 1 && household.count !== followingCount) return { status: 'uncertain', next: i };
    value = followingCount;
  }
  // A detached "and a half" or attached Arabic "ونص".
  const joined = tokens[i]?.key;
  if (value !== undefined && joined && ['ونص', 'ونصف', 'وربع'].includes(joined)) {
    value += joined === 'وربع' ? .25 : .5; i++;
  } else if (value !== undefined && ['و', 'and', 'et', 'w'].includes(joined)) {
    let j = i + 1;
    if (articles.has(tokens[j]?.key) || (joined === 'et' && ['un','une'].includes(tokens[j]?.key))) j++;
    const fraction = valueOf(tokens[j]);
    if (fraction !== undefined && fraction < 1) { value += fraction; i = j + 1; }
  }
  if (small.has(tokens[i]?.key) || large.has(tokens[i]?.key) || otherSizes.has(tokens[i]?.key)) i++;
  if (i <= start) return;
  if (value === undefined) return { status: 'uncertain', next: i };
  return { status: 'explicit', value, unit: kind, next: i };
}

function readUnknown(tokens: Token[], start: number): Reading | undefined {
  const unknown = unknownPhrases.find(parts => parts.every((part, j) => tokens[start + j]?.key === part));
  if (unknown) {
    let next = start + unknown.length;
    if (['كمية', 'الكمية', 'شحال', 'قديش', 'قديه', 'how', 'combien', 'ch7al'].includes(tokens[next]?.key)) next++;
    return { status: 'uncertain', next };
  }
}

function read(tokens: Token[], start: number): Reading | undefined {
  const word = tokens[start]?.key;
  if (!word) return;
  const unknown = readUnknown(tokens, start);
  if (unknown) return unknown;
  const uncertainPrefix = negatives.has(word) || approximations.has(word);
  const a = exact(tokens, uncertainPrefix ? start + 1 : start);
  if (!a) return;
  if (ranges.has(tokens[a.next]?.key)) {
    const b = exact(tokens, a.next + 1);
    if (b) return { status: 'uncertain', next: b.next };
  }
  if (uncertainPrefix || approximations.has(tokens[a.next]?.key)) {
    return { status: 'uncertain', next: approximations.has(tokens[a.next]?.key) ? a.next + 1 : a.next };
  }
  return a;
}

function answer(source: string, tokens: Token[], start: number, item: Reading): RegionalPortion {
  const { status, value, unit } = item;
  const text = source.slice(tokens[start].start, tokens[item.next - 1].end);
  return status === 'explicit'
    ? { status, text, ...(value === undefined ? {} : { value }), ...(unit ? { unit } : {}) }
    : { status, text };
}

function scanBefore(source: string): RegionalPortion | undefined {
  const tokens = tokenize(source.slice(-180));
  const bounded = source.slice(-180);
  if (!tokens.length) return;
  let end = tokens.length;
  if (connectors.has(tokens[end - 1]?.key)) end--;
  if (end < 1) return;
  // Earliest valid parse wins, so a full phrase ("2 small bowls", "not
  // half", "one or two") cannot silently become the final word/count.
  for (let i = Math.max(0, end - 12); i < end; i++) {
    const item = read(tokens.slice(0, end), i);
    if (item?.next !== end) continue;
    if (tokens[i - 1]?.key.includes(':') || (item.unit === 'piece' && clockLeft.has(tokens[i - 1]?.key))) continue;
    // Prevent sliding past unparsed negation, an unknown amount, or a clock
    // qualifier to reinterpret its tail as a standalone positive portion.
    if (item.status === 'explicit' && (negatives.has(tokens[i - 1]?.key) || approximations.has(tokens[i - 1]?.key))) continue;
    return answer(bounded, tokens, i, item);
  }
}

function scanAfter(source: string): RegionalPortion | undefined {
  const bounded = source.slice(0, 180);
  const tokens = tokenize(bounded);
  let start = 0;
  if (['،', ',', ':'].includes(tokens[start]?.key)) start++;
  if (uncertaintyLinks.has(tokens[start]?.key)) {
    const item = readUnknown(tokens, start + 1);
    if (!item) return;
    const next = tokens[item.next]?.key;
    if (next && !suffixStops.has(next) && !/^و\p{L}/u.test(next)) return;
    return answer(bounded, tokens, start + 1, item);
  }
  if (suffixLinks.has(tokens[start]?.key)) {
    start++;
    if (tokens[start]?.key === ':' || tokens[start]?.key === '=') start++;
  } else if (tokens[start]?.key === '(') {
    start++; // explicit parenthetical immediately after the dish
  }
  const item = read(tokens, start);
  if (!item) return;
  const next = tokens[item.next]?.key;
  // Never claim amounts from "dish 2 pieces bread", even if there is no
  // comma/conjunction. An attached amount may stop or be followed by a
  // known separate clause marker, never by an unrecognized food word.
  // Exposed uncertainty phrases already promise nothing numerically.
  if (next && !suffixStops.has(next) && !/^و\p{L}/u.test(next)) return;
  return answer(bounded, tokens, start, item);
}

/** Parse the input beside a recognized dish, not amounts elsewhere in the note. */
export function parseRegionalPortion(before: string, after: string): RegionalPortion {
  const left = scanBefore(before);
  const right = scanAfter(after);
  if (!left) return right ?? MISSING;
  if (!right) return left;
  // Two independently stated, contradictory quantities or an immediate
  // uncertainty cue are not silently resolved into a numeric claim.
  if (left.status === 'uncertain') return left;
  if (right.status === 'uncertain') return right;
  if (left.value === right.value && left.unit === right.unit) return left;
  return { status: 'uncertain', text: right.text };
}
