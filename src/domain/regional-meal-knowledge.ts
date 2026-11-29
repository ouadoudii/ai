import { REGIONAL_DISHES } from './regional-meal-atlas';
import { parseRegionalPortion } from './regional-meal-portion';

const normal = (text: string) => text.normalize('NFKC').toLowerCase().normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/ـ/gu, '').replace(/[أإآٱ]/gu, 'ا')
  .replace(/ى/gu, 'ي').replace(/ة/gu, 'ه');

const scan = (text: string) => Array.from(text.matchAll(/[\p{L}\p{M}\p{N}]+/gu), m => ({
  text: normal(m[0]), start: m.index, end: m.index + m[0].length,
}));
const probe = (text: string) => scan(text).map(x => x.text).filter(Boolean).join(' ');
const aliases = REGIONAL_DISHES.flatMap(dish => [
  ...dish.variants.flatMap(variant => variant.aliases.map(text => ({dish, label: variant.label, phrase: scan(text), variant: true}))),
  ...dish.aliases.map(text => ({dish, label: dish.label, phrase: scan(text), variant: false})),
]).filter(p => p.phrase.length).sort((a, b) => b.phrase.length - a.phrase.length || Number(b.variant) - Number(a.variant));

const arabicPrefixes = ['ال', 'بال', 'ب', 'وال', 'وبال', 'و'];
const tokenMatches = (word: string, alias: string, first: boolean) => word === alias
  || (first && /^\p{Script=Arabic}/u.test(alias) && arabicPrefixes.some(prefix => word === prefix + alias));

const separators = /[،؛;!؟?\n]|(?<!\p{Nd})[.,]|[.,](?!\p{Nd})/gu;
function immediateClause(text: string, start: number, end: number) {
  let left = 0, right = text.length, continued = false;
  for (const match of text.matchAll(separators)) {
    if (match.index < start) left = match.index + 1;
    else if (match.index >= end) {
      if (!continued && /^[،,]$/u.test(match[0]) && !text.slice(end, match.index).trim()) {
        const tail = text.slice(match.index + 1, Math.min(text.length, match.index + 80)).split(separators)[0];
        const repair = tail.match(/^\s*(?:لا|أقصد|قصدي|actually|non)\s+(.*)$/iu);
        const reading = parseRegionalPortion('', repair?.[1] ?? tail);
        if (reading.status !== 'missing' || /^\s*(?:الكمي[هة] مجهول[هة]|unknown amount|portion inconnue)(?:\s|$)/iu.test(tail)) { continued = true; continue; }
      }
      right = match.index;
      break;
    }
  }
  return { before: text.slice(Math.max(left, start - 95), start), after: text.slice(end, Math.min(right, end + 95)) };
}

const noIntake = [
  'ما اكلت', 'ماكلتش', 'ماكليتش', 'ما كليتش', 'ما اكلتش', 'ما اكلناش', 'لم اكل', 'لم اتناول',
  'ما شربت', 'ما خديتش', 'ماخديتش', 'مدوقتش', 'مدقتش', 'ما دوقتش', 'ما ذقت', 'ماشي', 'مش', 'مو', 'بدون', 'بلا',
  'من غير', 'غير', 'ولا', 'لا', 'not', 'no', 'without', 'pas', 'pas de', 'pas mange', 'sans', 'ma klitch',
];
const notYet = [
  'سوف', 'غادي ناكل', 'بكره', 'بكرا', 'غدا ناكل', 'بدي', 'بغيت', 'نفسي في', 'نفسي ب', 'حاب',
  'ابغى', 'ناوي', 'شنو الوصفه', 'الوصفه ديال', 'كيف اطبخ', 'كيف ندير', 'عملت للضيوف', 'ما طلبت',
  'كنت قلت', 'قلت ليك', 'قلت', 'كنت اقول', 'menu', 'recipe', 'wanted', 'plan to',
  'ساكل', 'ساتناول', 'ساذوق', 'ساجرب', 'سنجرب', 'غادي نجرب', 'ghadi', 'ghada', 'ghdda', 'نطيب', 'غادي نطيب', 'فيديو وصفه', 'video recette', 'will eat', 'going to eat', 'will have', 'je mangerai', 'عايز وصفه', 'اريد وصفه',
  'je veux', 'je vais', 'tomorrow',
];
const consumed = [
  'اكلت', 'اكلنا', 'كليت', 'كلينا', 'تناولت', 'تغديت', 'تعشيت', 'فطرت', 'دقت', 'جربت', 'كان اكلي', 'ate', 'had', 'mange', 'ai mange', 'klit', 'tglit',
];

function lastCue(text: string, phrases: string[]) {
  const padded = ' ' + text + ' ';
  let latest = { index: -1, end: -1 };
  for (const value of phrases) {
    const phrase = probe(value);
    const index = padded.lastIndexOf(' ' + phrase + ' ');
    if (index >= 0 && (index > latest.index || (index === latest.index && index + phrase.length > latest.end))) {
      latest = { index, end: index + phrase.length };
    }
  }
  return latest;
}
function notConsumed(before: string, after: string) {
  const l = probe(before);
  const r = probe(after);
  const negative = lastCue(l, noIntake);
  const actual = lastCue(l, consumed);
  const hypothetical = lastCue(l, notYet);
  const otherSubjects = ['صاحبي','صديقي','صديقتي','صحبتي','ابني','ابنتي','اختي','امي','ابي','اخوي','اخي','زوجي','زوجتي',
    'my friend','my brother','my mother','my mom','my father','my child','mon ami','ma soeur','ma mere'];
  const otherSubject = lastCue(l, otherSubjects);
  const firstPerson = lastCue(l, ['انا', 'i', 'je']);
  const withAnother = lastCue(l, otherSubjects.flatMap(subject => ['مع ' + subject, 'with ' + subject, 'avec ' + subject]));
  if (otherSubject.index >= 0 && otherSubject.index > firstPerson.index && withAnother.end < otherSubject.end) return true;
  const uncertainIntake = /(?:^|\s)(?:(?:مش فاكر|مو متاكد|ما بعرف|ما عارف|ما ادري|لا اعرف|لست متاكدا|not sure|don t remember|do not remember) (?:اذا|ان|هل|if|whether)|i might have eaten)(?:\s|$)/u;
  const shared = lastCue(l, ['شاركنا','تقاسمنا','قسمنا','اكلنا سوا','shared','on a partage','partage un','with everyone']);
  if (uncertainIntake.test(l) || (shared.index >= 0 && actual.index <= shared.end + 1)) return true;
  // In "ما أكلت" the consuming verb is itself inside or immediately
  // follows the negation, not an independent positive reset.
  if (negative.index >= 0 && actual.index <= negative.end + 1) return true;
  if (hypothetical.index > actual.index) return true;
  if (/(?:^|\s)(?:فالقصه|في القصه|in the story)(?:\s|$)/u.test(l)) return true;
  return /^(?:ما(?:شي|ش) (?:عليا|ديالي)|ما (?:اكلته|اكلتها|كليته|كليتها|طلبته|طلبتها)|ماكلتوش|ماكلتهاش|did not eat|didn t eat)(?:\s|$)/u.test(r);
}

type Portion = ReturnType<typeof parseRegionalPortion>;
export type RegionalMealKnowledge = {
  id: typeof REGIONAL_DISHES[number]['id'];
  label: string;
  originalDish: string;
  portion: Portion;
};

function scanRegionalMentions(transcript: string) {
  type Mention = { start: number; end: number; intake: boolean; meal: RegionalMealKnowledge };
  const words = scan(transcript);
  const result: Mention[] = [];
  for (let i = 0; i < words.length; i++) {
    const alias = aliases.find(a => a.phrase.every((word, k) => words[i + k] &&
      tokenMatches(words[i + k].text, word.text, k === 0)
      && (k === 0 || /^[\s-]+$/u.test(transcript.slice(words[i + k - 1].end, words[i + k].start)))));
    if (!alias) continue;
    const start = words[i].start, end = words[i + alias.phrase.length - 1].end;
    const {before, after} = immediateClause(transcript, start, end);
    const intake = !notConsumed(before, after);
    const repair = after.match(/^\s*[،,]?\s*(?:لا|أقصد|قصدي|actually|non)\s+(.*)$/iu);
    const fixed = repair ? parseRegionalPortion('', repair[1]) : null;
    const explicitUnknown = after.match(/^\s*[،,]?\s*((?:الكمي[هة] مجهول[هة]|unknown amount|portion inconnue))(?:\s|$)/iu);
    const portion: Portion = !intake ? {status: 'missing'} : fixed && fixed.status !== 'missing' ? fixed
      : explicitUnknown ? {status: 'uncertain', text: explicitUnknown[1]} : parseRegionalPortion(before, after);
    // Prevent a serving of the regional dish from being parsed again as the
    // amount of a neighboring food after the dish phrase is consumed.
    const phrase = portion.status === 'explicit' ? portion.text : undefined;
    const correctedPrefix = fixed?.status === 'explicit' ? parseRegionalPortion(before, '') : null;
    const prefixPhrase = correctedPrefix?.status === 'explicit' ? correctedPrefix.text : phrase;
    const beforeAt = prefixPhrase ? before.lastIndexOf(prefixPhrase) : -1;
    const afterAt = phrase ? after.indexOf(phrase) : -1;
    const beforeDistance = beforeAt >= 0 && prefixPhrase ? before.length - beforeAt - prefixPhrase.length : Infinity;
    const usePrefixAmount = beforeAt >= 0 && (fixed?.status === 'explicit' || afterAt < 0 || beforeDistance <= afterAt);
    const useSuffixAmount = afterAt >= 0 && (fixed?.status === 'explicit' || !usePrefixAmount);
    result.push({
      start: usePrefixAmount ? start - before.length + beforeAt : start,
      end: useSuffixAmount && phrase ? end + afterAt + phrase.length : end,
      intake,
      meal: {id: alias.dish.id, label: alias.label, originalDish: transcript.slice(start, end), portion},
    });
    i += alias.phrase.length - 1;
  }
  return result;
}

export function identifyRegionalMeals(transcript: string) {
  return scanRegionalMentions(transcript).filter(x => x.intake).map(x => x.meal);
}

export function regionalExtractionInput(transcript: string) {
  const mentions = scanRegionalMentions(transcript);
  let cursor = 0;
  const unclaimed: string[] = [];
  for (const { start, end } of mentions) {
    if (start >= cursor) unclaimed.push(transcript.slice(cursor, start), ' ');
    cursor = Math.max(cursor, end);
  }
  unclaimed.push(transcript.slice(cursor));
  return { meals: mentions.filter(x => x.intake).map(x => x.meal), unclaimed: unclaimed.join('') };
}

export const getSingleRegionalMeal = (transcript: string) => {
  const dishes = identifyRegionalMeals(transcript);
  return dishes.length === 1 ? dishes[0] : null;
};

export function supportsSingleRegionalReview(transcript: string) {
  const p = probe(transcript);
  // Current app's review editor is single-meal and must not swallow other
  // meal or wellbeing events in a mixed voice message.
  const positives = scan(transcript).filter(t => ['فطرت','تغديت','تعشيت','اكلت','كليت'].map(normal)
    .some(cue => t.text === cue || t.text === 'و' + cue));
  const anchors = [
    /(?:^|\s)(?:و?(?:الفطور|فطرت|الصبح|الصباح)|breakfast|matin|petit dejeuner)(?:\s|$)/iu,
    /(?:^|\s)(?:و?(?:الغدا|الغداء|تغديت|الظهر)|lunch|dejeuner|midi)(?:\s|$)/iu,
    /(?:^|\s)(?:و?(?:العشا|العشاء|تعشيت|المساء)|dinner|diner|soir)(?:\s|$)/iu,
  ];
  const multipleSlots = anchors.filter(pattern => pattern.test(p)).length > 1;
  return positives.length <= 1 && !multipleSlots
    && !/(?:^|\s)(?:و?(?:نمت|نعست|صحيت|فقت|طاقتي|مزاجي|توتري|عطشان)|slept|woke|energy|mood|stress)(?:\s|$)/iu.test(p);
}

export function materialPortionQuestion(
  meal: RegionalMealKnowledge,
  transcript: string,
  language: 'ar'|'en'|'de'|'fr',
) {
  if (meal.portion.status !== 'missing' || !supportsSingleRegionalReview(transcript)) return '';
  if (language === 'de') return 'Wie viel hast du davon gegessen? Eine grobe Angabe reicht.';
  if (language === 'fr') return 'Quelle quantité en as-tu mangé ? Une estimation suffit.';
  if (language === 'en') return 'How much of it did you eat? A rough portion is enough.';
  return 'شحال كلّيت منها تقريباً؟ يكفي مثلاً نصف طبق أو طبق صغير.';
}

export const regionalDisplayItem = (meal: RegionalMealKnowledge) =>
  meal.portion.text && meal.portion.status === 'explicit' ? meal.portion.text + ' ' + meal.label : meal.label;
