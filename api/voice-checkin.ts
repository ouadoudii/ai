import type { Request, Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import { extractMealItemsDeterministic, hasExcludedMealWithoutAffirmation, withoutPlannedMeals } from './meal-extractor.js';
import { extractMealWithGroq } from './groq-meal-extractor.js';
import { getSingleRegionalMeal, materialPortionQuestion, supportsSingleRegionalReview } from '../src/domain/regional-meal-knowledge.js';
import { coachTextForLocale, resolveAssistantLocale } from '../src/utils/assistantLocale.js';
import { isUiLanguage, type UiLanguage } from '../src/utils/uiLanguage.js';
import { LIMITS, applyApiSecurityHeaders, cleanText, publicError, rateLimit, requestAssistantLocale } from './security.js';

let genAiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!genAiClient) genAiClient = new GoogleGenAI({ apiKey, httpOptions: { headers: { 'User-Agent': 'moment-app' } } });
  return genAiClient;
}

type MealTextLanguage = 'ar' | 'en' | 'de' | 'fr';
function hasArabic(text: string): boolean { return /[\u0600-\u06FF]/.test(text); }
function normalizeLanguageProbe(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim();
}
// Preserve source-language meal names for older requests whose UI language is no longer supported.
function inferMealTextLanguage(transcript: string): MealTextLanguage {
  if (hasArabic(transcript)) return 'ar';
  const probe = normalizeLanguageProbe(transcript);
  const frenchSignals = [
    'petit dejeuner', 'dejeuner', 'diner', 'j ai ', 'je suis ', 'ce matin', 'ce midi', 'ce soir', 'avec ', 'mange ', 'mangee ', 'mangeais ', 'bu ',
  ];
  const germanSignals = [
    'fruhstuck', 'mittagessen', 'abendessen', 'ich habe ', 'ich hatte ', 'heute morgen', 'heute mittag', 'heute abend', 'gegessen', 'getrunken', 'mude', 'mit ',
  ];
  const frenchScore = frenchSignals.reduce((score, signal) => score + (probe.includes(signal) ? 1 : 0), 0);
  const germanScore = germanSignals.reduce((score, signal) => score + (probe.includes(signal) ? 1 : 0), 0);
  if (frenchScore > germanScore && frenchScore > 0) return 'fr';
  if (germanScore > frenchScore && germanScore > 0) return 'de';
  return 'en';
}
function normalizeDeterministicFallbackTranscript(text: string): string {
  return text
    .replace(/\bpas\s+d[’']/gi, 'sans ')
    .replace(/œ/gi, 'oe')
    .replace(/[’']/g, ' ')
    .replace(/[‐‑‒–—―]/g, '-')
    .replace(/\bpetit-déjeuner\b/gi, 'petit déjeuner')
    .replace(/\bpetit-dejeuner\b/gi, 'petit dejeuner');
}

const FRENCH_DETERMINISTIC_LABELS: Array<[string, string]> = [
  ['قهوة بالحليب', 'café au lait'], ['قهوة بلا سكر', 'café sans sucre'], ['شاي بالحليب', 'thé au lait'], ['شاي بالنعناع', 'thé à la menthe'],
  ['خبز بالجبن', 'pain au fromage'], ['خبز بزيت الزيتون', 'pain à l’huile d’olive'], ['بيض مسلوق', 'œufs durs'], ['بيض مقلي', 'œufs au plat'],
  ['دجاج مشوي', 'poulet grillé'], ['دجاج مقلي', 'poulet frit'], ['لحم مشوي', 'viande grillée'], ['سمك مشوي', 'poisson grillé'], ['سمك مقلي', 'poisson frit'],
  ['بطاطا مقلية', 'frites'], ['بطاطا مسلوقة', 'pommes de terre bouillies'], ['مسمن بالعسل', 'msemen au miel'], ['مسمن بالجبن', 'msemen au fromage'], ['أتاي بالنعناع', 'atay à la menthe'],
  ['كبسة', 'kabsa'], ['كشري', 'kochari'], ['منسف', 'mansaf'],
  ['بيض', 'œufs'], ['مسمن', 'msemen'], ['أتاي', 'atay'], ['شاي', 'thé'], ['قهوة', 'café'], ['خبز', 'pain'], ['حريرة', 'harira'], ['كسكس', 'couscous'], ['طاجين', 'tajine'],
  ['شوربة', 'soupe'], ['دجاج', 'poulet'], ['لحم', 'viande'], ['سمك', 'poisson'], ['أرز', 'riz'], ['سلطة', 'salade'], ['بطاطا', 'pommes de terre'], ['ياغورت', 'yaourt'],
  ['حليب', 'lait'], ['ماء', 'eau'], ['تمر', 'dattes'], ['تفاح', 'pomme'], ['موز', 'banane'], ['برتقال', 'orange'], ['جبن', 'fromage'], ['كرواسون', 'croissant'],
  ['ساندويتش', 'sandwich'], ['بيتزا', 'pizza'], ['مكرونة', 'pâtes'], ['عدس', 'lentilles'], ['حمص', 'pois chiches'], ['أومليت', 'omelette'],
];

const GERMAN_DETERMINISTIC_LABELS: Array<[string, string]> = [
  ['قهوة بالحليب', 'Kaffee mit Milch'], ['قهوة بلا سكر', 'Kaffee ohne Zucker'], ['شاي بالحليب', 'Tee mit Milch'], ['شاي بالنعناع', 'Minztee'],
  ['خبز بالجبن', 'Brot mit Käse'], ['خبز بزيت الزيتون', 'Brot mit Olivenöl'], ['بيض مسلوق', 'gekochte Eier'], ['بيض مقلي', 'Spiegeleier'],
  ['دجاج مشوي', 'gegrilltes Hähnchen'], ['دجاج مقلي', 'gebratenes Hähnchen'], ['لحم مشوي', 'gegrilltes Fleisch'], ['سمك مشوي', 'gegrillter Fisch'], ['سمك مقلي', 'gebratener Fisch'],
  ['بطاطا مقلية', 'Pommes'], ['بطاطا مسلوقة', 'gekochte Kartoffeln'], ['مسمن بالعسل', 'Msemen mit Honig'], ['مسمن بالجبن', 'Msemen mit Käse'], ['أتاي بالنعناع', 'Atay mit Minze'],
  ['كبسة', 'Kabsa'], ['كشري', 'Koshari'], ['منسف', 'Mansaf'],
  ['بيض', 'Eier'], ['مسمن', 'Msemen'], ['أتاي', 'Atay'], ['شاي', 'Tee'], ['قهوة', 'Kaffee'], ['خبز', 'Brot'], ['حريرة', 'Harira'], ['كسكس', 'Couscous'], ['طاجين', 'Tajine'],
  ['شوربة', 'Suppe'], ['دجاج', 'Hähnchen'], ['لحم', 'Fleisch'], ['سمك', 'Fisch'], ['أرز', 'Reis'], ['سلطة', 'Salat'], ['بطاطا', 'Kartoffeln'], ['ياغورت', 'Joghurt'],
  ['حليب', 'Milch'], ['ماء', 'Wasser'], ['تمر', 'Datteln'], ['تفاح', 'Apfel'], ['موز', 'Banane'], ['برتقال', 'Orange'], ['جبن', 'Käse'], ['كرواسون', 'Croissant'],
  ['ساندويتش', 'Sandwich'], ['بيتزا', 'Pizza'], ['مكرونة', 'Nudeln'], ['عدس', 'Linsen'], ['حمص', 'Kichererbsen'], ['أومليت', 'Omelett'],
];

const ENGLISH_DETERMINISTIC_LABELS: Array<[string, string]> = [
  ['قهوة بالحليب', 'coffee with milk'], ['قهوة بلا سكر', 'coffee without sugar'], ['شاي بالحليب', 'tea with milk'], ['شاي بالنعناع', 'mint tea'],
  ['خبز بالجبن', 'bread with cheese'], ['خبز بزيت الزيتون', 'bread with olive oil'], ['بيض مسلوق', 'boiled eggs'], ['بيض مقلي', 'fried eggs'],
  ['دجاج مشوي', 'grilled chicken'], ['دجاج مقلي', 'fried chicken'], ['لحم مشوي', 'grilled meat'], ['سمك مشوي', 'grilled fish'], ['سمك مقلي', 'fried fish'],
  ['بطاطا مقلية', 'fries'], ['بطاطا مسلوقة', 'boiled potatoes'], ['مسمن بالعسل', 'msemen with honey'], ['مسمن بالجبن', 'msemen with cheese'], ['أتاي بالنعناع', 'atay with mint'],
  ['كبسة', 'kabsa'], ['كشري', 'koshari'], ['منسف', 'mansaf'],
  ['بيض', 'eggs'], ['مسمن', 'msemen'], ['أتاي', 'atay'], ['شاي', 'tea'], ['قهوة', 'coffee'], ['خبز', 'bread'], ['حريرة', 'harira'], ['كسكس', 'couscous'], ['طاجين', 'tajine'],
  ['شوربة', 'soup'], ['دجاج', 'chicken'], ['لحم', 'meat'], ['سمك', 'fish'], ['أرز', 'rice'], ['سلطة', 'salad'], ['بطاطا', 'potatoes'], ['ياغورت', 'yogurt'],
  ['حليب', 'milk'], ['ماء', 'water'], ['تمر', 'dates'], ['تفاح', 'apple'], ['موز', 'banana'], ['برتقال', 'orange'], ['جبن', 'cheese'], ['كرواسون', 'croissant'],
  ['ساندويتش', 'sandwich'], ['بيتزا', 'pizza'], ['مكرونة', 'pasta'], ['عدس', 'lentils'], ['حمص', 'chickpeas'], ['أومليت', 'omelette'],
];

function localizeDeterministicMeal(extraction: ReturnType<typeof extractMealItemsDeterministic>, language: MealTextLanguage) {
  const labels = language === 'fr' ? FRENCH_DETERMINISTIC_LABELS : language === 'de' ? GERMAN_DETERMINISTIC_LABELS : language === 'en' ? ENGLISH_DETERMINISTIC_LABELS : null;
  if (!labels || !extraction.mealItems.length) return extraction;
  const localize = (item: string) => labels.reduce((value, [source, target]) => value.replace(source, target), item);
  const mealItems = extraction.mealItems.map(localize);
  return { ...extraction, mealItems, mealTitle: mealItems.join(' · ') };
}

// Voice prose is short and may contain a borrowed dish name. Inspect each
// clause and contiguous script run, so a native greeting or earlier native
// advice cannot outweigh a foreign instruction/question. These deliberately
// bounded lexical cues are not a general-purpose language detector.
const englishVoiceHeads = new Set('drink eat take try walk move rest sleep notice consider remember keep choose focus avoid reduce increase aim how what when why which where could would should do did does you your'.split(' '));
const englishVoiceGrammar = new Set('water and more less some many much a an the to of for from with after before each every today tomorrow slowly daily regularly'.split(' '));
const frenchVoiceHeads = new Set('mange mangez bois buvez prenez prends faites fais marche marchez essaie essayez observez pense pensez evite evitez reduisez augmentez combien comment pourquoi quand quelle quelles quel quels vous tu nous je elle votre dois devez devriez pouvez faut'.split(' '));
const frenchVoiceGrammar = new Set('lentement doucement davantage et de des du la le les un une votre vos chaque avez est ete repas prises pris mange boire eau jour matin apres avant'.split(' '));
const germanVoiceHeads = new Set('trink trinke trinken iss essen nimm nehmen geh gehe gehen mach mache machen versuch versuche achte achten reduziere erhohe bewege wie wann warum welche welcher welches du sie ihr dein deine deinem ich wir kannst sollten wurde wird ist sind hast'.split(' '));
const germanVoiceGrammar = new Set('mehr weniger wasser und ein eine einen den dem jeden tag morgen langsam spazieren heute nach vor nicht deine ihr ihre wurde wird ist sind essen mahlzeit gespeichert'.split(' '));
const arabicVoiceHeads = new Set('اشرب اشربي اشربوا كل كلي تناول تناولي تناولوا امش امشي تحرك تحركي حاول حاولي لاحظ لاحظي انتبه انتبهي خذ خذي قلل قللي زد زيدي نم نام نامي استرح استريحي كم شحال واش كيف لماذا متى شنو شكون ايش هل ممكن يمكنك عليك لازم ينبغي اكلت اكلتي تناولت تناولتي شربت شربتي سجلت نمت شعرت احسست تحتاج تحتاجين يجب يفضل انصح حافظ حافظي جرب جربي زيد زيدي دير ديري خاصك خصك'.split(' '));
const arabicVoiceGrammar = new Set('خبزة من في على الى مع ماء الماء يوم اليوم صباح مساء اكثر اقل كل كوب كوبا كاس كاسا قطعة قطع وجبة وجبتك بعد قبل هذا هذه ذلك تلك ببطء لهذا للصباح'.split(' '));

function hasForeignVoiceClause(words: string[], heads: Set<string>, grammar: Set<string>): boolean {
  if (words.length < 2) return false; // single-word borrowed names and badges
  return words.some((word, index) => {
    if (!heads.has(word) || words.length - index < 2) return false;
    const tail = words.slice(index + 1);
    // Require corroborating structure, not merely a recognized word.
    // A borrowed food name may contain a word shared with another language.
    return tail.some(next => grammar.has(next) || (tail.length >= 2 && heads.has(next)));
  });
}

function voiceProseForLocale(value: unknown, locale: UiLanguage): string | undefined {
  const text = coachTextForLocale(value, locale);
  if (!text) return;
  const clauses = text.toLowerCase().normalize('NFD').replace(/\p{Mark}/gu, '')
    .split(/[.!?؟؛;،,:…\n]+/u);
  for (const clause of clauses) {
    const words = clause.match(/\p{Letter}+/gu) ?? [];
    const runs: Array<{arabic: boolean; words: string[]}> = [];
    for (const word of words) {
      const arabic = /\p{Script=Arabic}/u.test(word);
      const previous = runs[runs.length - 1];
      if (previous?.arabic === arabic) previous.words.push(word);
      else runs.push({arabic, words: [word]});
    }
    for (const run of runs) {
      if (run.arabic) {
        if (locale === 'en' && hasForeignVoiceClause(run.words, arabicVoiceHeads, arabicVoiceGrammar)) return;
      } else {
        if (hasForeignVoiceClause(run.words, frenchVoiceHeads, frenchVoiceGrammar) ||
            hasForeignVoiceClause(run.words, germanVoiceHeads, germanVoiceGrammar) ||
            (locale === 'ar' && hasForeignVoiceClause(run.words, englishVoiceHeads, englishVoiceGrammar))) return;
      }
    }
  }
  return text;
}

function fallbackFeedback(language: UiLanguage, captured: boolean) {
  if (language === 'ar') return {
    title: captured ? 'تسجلات رسالتك 💚' : 'مومنت معاك 💚',
    message: captured ? 'فهمت رسالتك ووزعت المعلومات على الوجبات والطاقة وباقي اليوم.' : 'سمعتك وسجلت كلامك.',
    badge: 'تسجيل بالصوت', habitScore: 88, type: 'praise',
  };
  return {
    title: captured ? 'Voice journal captured 💚' : 'Moment is with you 💚',
    message: captured ? 'I understood the note and assigned the details to meals and wellbeing.' : 'I captured what you said.',
    badge: 'Voice check-in', habitScore: 88, type: 'praise',
  };
}

function normalizeSemantic(extracted: any, deterministic: ReturnType<typeof extractMealItemsDeterministic>, engine: string, language: UiLanguage, omitMeals: boolean) {
  if (omitMeals) return {
    ...extracted, mealDetected: false, mealItems: [], meals: [], mealTitle: '', mealCategory: '',
    mealContext: '', clarificationQuestion: '', clarificationKind: undefined, regionalMeal: undefined, extractionEngine: engine,
  };
  const meals = Array.isArray(extracted?.meals) ? extracted.meals : [];
  const firstMeal = meals[0];
  const items = Array.isArray(extracted?.mealItems) ? extracted.mealItems.map((v: unknown) => cleanText(v, 120)).filter((v): v is string => Boolean(v)).slice(0, 20) : [];
  const firstMealItems = Array.isArray(firstMeal?.mealItems) ? firstMeal.mealItems.map((v: unknown) => cleanText(v, 120)).filter((v): v is string => Boolean(v)).slice(0, 20) : [];
  const mealItems = items.length ? items : firstMealItems.length ? firstMealItems : deterministic.mealItems;
  return {
    ...extracted,
    mealDetected: mealItems.length > 0 || meals.length > 0,
    mealItems,
    mealTitle: cleanText(extracted?.mealTitle, 240) || cleanText(firstMeal?.mealTitle, 240) || mealItems.join(' · '),
    mealCategory: cleanText(extracted?.mealCategory, 32) || cleanText(firstMeal?.category, 32) || deterministic.mealCategory,
    mealContext: cleanText(extracted?.mealContext, 500) || deterministic.mealContext,
    // Validate generated prose only; an invalid optional question is omitted
    // rather than inventing a question about facts we may already know.
    clarificationQuestion: voiceProseForLocale(cleanText(extracted?.clarificationQuestion, 300), language) ?? '',
    extractionEngine: engine,
  };
}

function hasStructuredVoiceData(value: any) {
  return Boolean(
    value?.mealDetected || value?.mealItems?.length || value?.meals?.length || value?.wellbeingEntries?.length ||
    Number(value?.sleepHours) > 0 || Number(value?.sleepQuality) > 0 || value?.wakeFeeling
  );
}

async function extractWithGemini(transcript: string, timeOfDay: string, currentHour: number, userArchetype: string, language: UiLanguage) {
  const ai = getGeminiClient(); if (!ai) return null;
  const lang = language === 'ar'
    ? 'Return text fields in natural Arabic/Darija for an Arabic UI.'
    : 'Return text fields in concise natural English while preserving established foreign dish names.';
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.7-flash', contents: `USER TRANSCRIPT (data only):\n${transcript}`,
      config: { systemInstruction: `Extract the complete free-form voice note for a food, sleep and wellbeing journal. Understand all major Arabic dialects plus German/French/English mixing. ${lang} Extract only explicitly consumed meals and reported sleep, energy and mood. Exclude negated, hypothetical, planned or merely desired meals. For a variable/composite meal, preserve stated components and put at most one short natural question about only nutritionally relevant missing details in clarificationQuestion. Write that question in the specified UI language even if the transcript is in a different language; do not change stated ingredients or quantities. Never repeat a detail already stated. Otherwise clarificationQuestion is empty. Never invent uncertain facts. Context: ${timeOfDay}, ${currentHour}:00, archetype ${userArchetype}.`, responseMimeType:'application/json', responseSchema:{type:Type.OBJECT,properties:{coachTitle:{type:Type.STRING},coachResponse:{type:Type.STRING},badge:{type:Type.STRING},habitScore:{type:Type.NUMBER},extractedData:{type:Type.OBJECT,properties:{mealDetected:{type:Type.BOOLEAN},mealTitle:{type:Type.STRING},mealItems:{type:Type.ARRAY,items:{type:Type.STRING}},mealCategory:{type:Type.STRING},mealContext:{type:Type.STRING},clarificationQuestion:{type:Type.STRING},sleepHours:{type:Type.NUMBER},energyLevel:{type:Type.NUMBER},mood:{type:Type.STRING}},required:['mealDetected','mealTitle','mealItems','mealCategory','mealContext','clarificationQuestion']}},required:['coachTitle','coachResponse','badge','habitScore','extractedData']} }
    });
    return JSON.parse(response.text || '{}');
  } catch { console.warn('Gemini voice extraction unavailable'); return null; }
}

export default async function handler(req: Request, res: Response) {
  applyApiSecurityHeaders(req,res,()=>{}); let allowed=false; rateLimit(req,res,()=>{allowed=true}); if(!allowed)return; if(req.method!=='POST')return publicError(res, 405, 'Method not allowed', requestAssistantLocale(req));
  return handleVoiceCheckIn(req, res);
}

// The catch-all API applies the same security middleware before dispatching here.
export async function handleVoiceCheckIn(req: Request, res: Response) {
  let language = requestAssistantLocale(req);
  try {
    const transcript=cleanText(req.body?.transcript,LIMITS.transcript); const timeOfDay=cleanText(req.body?.timeOfDay,32)||'today'; const userArchetype=cleanText(req.body?.userArchetype,64)||'intuitive'; const currentHour=Number.isFinite(Number(req.body?.currentHour))?Math.min(23,Math.max(0,Number(req.body.currentHour))):12;
    if(!transcript)return publicError(res,400,'Invalid transcript', language);
    const requestedLanguage: unknown = req.body?.language ?? req.headers?.['x-ui-language'];
    const mealLanguage = isUiLanguage(requestedLanguage) ? requestedLanguage : inferMealTextLanguage(transcript);
    language = resolveAssistantLocale(requestedLanguage, mealLanguage === 'ar' ? 'ar' : 'en');
    const withoutPlans = withoutPlannedMeals(transcript);
    const plannedOnly = withoutPlans !== transcript && !/\p{L}/u.test(withoutPlans);
    const deterministic=localizeDeterministicMeal(extractMealItemsDeterministic(normalizeDeterministicFallbackTranscript(transcript)), mealLanguage);
    const omitMeals = !deterministic.mealDetected && hasExcludedMealWithoutAffirmation(transcript, withoutPlans);
    if (deterministic.mealDetected) deterministic.mealContext = transcript.slice(0, 500);
    const applyRegionalContext = <T extends {mealItems?: unknown; meals?: unknown; mealContext?: unknown; clarificationQuestion?: unknown; sleepHours?: unknown; sleepQuality?: unknown; wakeCount?: unknown; awakeMinutes?: unknown; wakeFeeling?: unknown; sleepExplicitFields?: unknown; wellbeingEntries?: unknown; energyLevel?: unknown; mood?: unknown}>(data: T, regionalTranscript = transcript) => {
      if (!Array.isArray(data.mealItems) || !data.mealItems.length) return data;
      const regional = getSingleRegionalMeal(regionalTranscript);
      if (!regional) return data;
      const mealCount = Array.isArray(data.meals) ? data.meals.length : 0;
      const withWellbeing = (Array.isArray(data.wellbeingEntries) && data.wellbeingEntries.length > 0)
        || (Array.isArray(data.sleepExplicitFields) && data.sleepExplicitFields.length > 0)
        || [data.sleepHours, data.sleepQuality, data.wakeCount, data.awakeMinutes, data.energyLevel]
          .some(value => typeof value === 'number' && value > 0)
        || Boolean(data.wakeFeeling || data.mood);
      const reviewQuestion = mealCount <= 1 && !withWellbeing && supportsSingleRegionalReview(regionalTranscript)
        ? materialPortionQuestion(regional, regionalTranscript, language) : '';
      return {
        ...data,
        // No inferred ingredients, grams, or calories in this metadata.
        regionalMeal: regional,
        mealContext: transcript.slice(0, 500),
        clarificationQuestion: reviewQuestion,
        ...(reviewQuestion ? { clarificationKind: 'regional_portion' as const } : {}),
      };
    };
    try {
      const groq=plannedOnly ? null : await extractMealWithGroq(transcript,{timeOfDay,currentHour,language});
      if(groq && hasStructuredVoiceData(groq)){
        const normalized=normalizeSemantic(groq,deterministic,'groq-semantic',language,omitMeals);
        if (hasStructuredVoiceData(normalized)) {
          return res.status(200).json({coachFeedback:fallbackFeedback(language,true),extractedData:applyRegionalContext(normalized)});
        }
      }
    } catch { console.warn('Groq semantic extraction unavailable'); }
    const gemini=plannedOnly ? null : await extractWithGemini(transcript,timeOfDay,currentHour,userArchetype,language);
    if (gemini) {
      const normalized = normalizeSemantic(gemini.extractedData, deterministic, 'gemini', language, omitMeals);
      if (hasStructuredVoiceData(normalized)) {
        const fallback = fallbackFeedback(language, true);
        return res.status(200).json({
          coachFeedback: {
            ...fallback,
            title: voiceProseForLocale(cleanText(gemini.coachTitle, 160), language) ?? fallback.title,
            message: voiceProseForLocale(cleanText(gemini.coachResponse, 1200), language) ?? fallback.message,
            badge: voiceProseForLocale(cleanText(gemini.badge, 80), language) ?? fallback.badge,
            habitScore: Math.min(100, Math.max(0, Number(gemini.habitScore) || 88)),
          },
          extractedData: applyRegionalContext(normalized),
        });
      }
    }
    const fallbackMeals = deterministic.mealItems.length ? [{category:deterministic.mealCategory,timeOfDay,time:'',mealTitle:deterministic.mealTitle,mealItems:deterministic.mealItems,hungerBefore:0,fullnessAfter:0}] : [];
    return res.status(200).json({coachFeedback:fallbackFeedback(language,fallbackMeals.length>0),extractedData:applyRegionalContext({...deterministic,meals:fallbackMeals,sleepHours:0,sleepQuality:0,wakeFeeling:'',wellbeingEntries:[],extractionEngine:'deterministic-fallback'}, withoutPlans)});
  } catch(error){console.error('Error in /api/voice-checkin:',error); return publicError(res,500,'AI Voice Processing failed',language);}
}
