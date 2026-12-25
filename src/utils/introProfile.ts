import { AppLanguage } from '../i18n';
import type { Scope } from '../auth/journalScope';
import { JournalConflict } from '../auth/journalScope';
import { LEGACY_INTRO_PROFILE_KEY, PersonalContextStorageError, personalContextKey, readPersonalContextLocked, requirePersonalScope, withPersonalContext, writePersonalContextLocked } from '../auth/personalContext';

export const INTRO_PROFILE_STORAGE_KEY=LEGACY_INTRO_PROFILE_KEY;

export type PlanPhase='morning'|'midday'|'evening';

export interface PersonalFirstPlan{
  title:string;
  rationale:string;
  focusAreas:string[];
  firstStep:string;
  phase:PlanPhase;
}

export interface IntroProfileDraft{
  summary:string;
  priorities:string[];
  preferences:string[];
  rawIntro:string;
  firstPlan:PersonalFirstPlan;
}

export interface IntroProfile extends IntroProfileDraft{
  confirmedAt:number;
}

const cleanList=(value:unknown,max=5)=>Array.isArray(value)
  ? value.filter((item):item is string=>typeof item==='string').map(item=>item.trim()).filter(Boolean).slice(0,max)
  : [];

const cleanPhase=(value:unknown):PlanPhase=>value==='morning'||value==='midday'||value==='evening'?value:'midday';

const extractJson=(value:string)=>{
  const trimmed=value.trim();
  const fenced=trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  const candidate=(fenced||trimmed).trim();
  const start=candidate.indexOf('{');
  const end=candidate.lastIndexOf('}');
  return start>=0&&end>start?candidate.slice(start,end+1):candidate;
};

const fallbackPlanCopy:Record<AppLanguage,{title:string;step:string}>={
  de:{title:'Dein erster Schritt',step:'Beobachte beim nächsten Check-in, was dir im Alltag auffällt.'},
  en:{title:'Your first step',step:'At your next check-in, notice what stands out in your everyday rhythm.'},
  fr:{title:'Ton premier pas',step:'Au prochain check-in, observe simplement ce qui ressort de ton quotidien.'},
  ar:{title:'خطوتك الأولى',step:'في تسجيلك القادم، لاحظ ببساطة ما يبرز في إيقاع يومك.'},
};

/**
 * Arabic-only is a presentation policy, not a migration of a person's saved
 * introduction. Older AI-generated plans can contain French/German/English
 * even after the app switches to Arabic. Never show those strings as UI copy,
 * and never pretend to translate or infer their meaning.
 */
const ARABIC_LETTERS=/[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FC]/u;
const LATIN_LETTERS=/[A-Za-zÀ-ÖØ-öø-ÿ]/u;
const isArabicPresentation=(value:string)=>ARABIC_LETTERS.test(value)&&!LATIN_LETTERS.test(value);

export function localizeIntroPlanForDisplay(plan:PersonalFirstPlan,language:AppLanguage):PersonalFirstPlan{
  const localized=localizeIntroPlanFallback(plan,language);
  if(language!=='ar')return localized;
  return{
    ...localized,
    title:isArabicPresentation(localized.title)?localized.title:fallbackPlanCopy.ar.title,
    rationale:isArabicPresentation(localized.rationale)?localized.rationale:'',
    focusAreas:localized.focusAreas.filter(isArabicPresentation),
    firstStep:isArabicPresentation(localized.firstStep)?localized.firstStep:fallbackPlanCopy.ar.step,
  };
}

const fallbackTitles=new Set(Object.values(fallbackPlanCopy).map(copy=>copy.title));
const fallbackSteps=new Set(Object.values(fallbackPlanCopy).map(copy=>copy.step));

export function localizeIntroPlanFallback(plan:PersonalFirstPlan,language:AppLanguage):PersonalFirstPlan{
  const copy=fallbackPlanCopy[language];
  return{
    ...plan,
    title:fallbackTitles.has(plan.title)?copy.title:plan.title,
    firstStep:fallbackSteps.has(plan.firstStep)?copy.step:plan.firstStep,
  };
}

const fallbackPlan=(rawIntro:string,language:AppLanguage='de'):PersonalFirstPlan=>{
  const copy=fallbackPlanCopy[language];
  return{title:copy.title,rationale:rawIntro.trim().slice(0,220),focusAreas:[],firstStep:copy.step,phase:'midday'};
};

export function safeIntroProfileDraft(value:unknown,rawIntro:string,language:AppLanguage='de'):IntroProfileDraft{
  const data=value&&typeof value==='object'?value as Record<string,unknown>:{};
  const planData=data.firstPlan&&typeof data.firstPlan==='object'?data.firstPlan as Record<string,unknown>:{};
  const fallback=fallbackPlan(rawIntro,language);
  return{
    summary:typeof data.summary==='string'&&data.summary.trim()?data.summary.trim().slice(0,420):rawIntro.trim().slice(0,420),
    priorities:cleanList(data.priorities),
    preferences:cleanList(data.preferences),
    rawIntro:rawIntro.trim().slice(0,3000),
    firstPlan:{
      title:typeof planData.title==='string'&&planData.title.trim()?planData.title.trim().slice(0,120):fallback.title,
      rationale:typeof planData.rationale==='string'&&planData.rationale.trim()?planData.rationale.trim().slice(0,420):fallback.rationale,
      focusAreas:cleanList(planData.focusAreas,3),
      firstStep:typeof planData.firstStep==='string'&&planData.firstStep.trim()?planData.firstStep.trim().slice(0,260):fallback.firstStep,
      phase:cleanPhase(planData.phase),
    },
  };
}

const languageName:Record<AppLanguage,string>={de:'German',en:'English',fr:'French',ar:'Arabic'};

export async function createIntroProfileDraft(rawIntro:string,language:AppLanguage,scope:Scope|undefined,guard:()=>boolean=()=>true,onPreimage?:(raw:string|null)=>void):Promise<IntroProfileDraft>{
  const intro=rawIntro.trim();
  if(!intro)return safeIntroProfileDraft({},'',language);
  const prompt=`Create a provisional onboarding profile AND one small personal first plan from the user's own introduction below. Return ONLY valid JSON with exactly these top-level keys: summary (string), priorities (array of short strings), preferences (array of short strings), firstPlan (object). firstPlan must contain exactly: title (string), rationale (string), focusAreas (array of 1-3 short strings), firstStep (one concrete observation/check-in instruction), phase (one of morning, midday, evening). Write all user-facing text in ${languageName[language]}. Choose the plan semantically from the whole message, not from keyword matching. Use only information the user explicitly stated. Do not infer health conditions, diagnoses, religion, ethnicity, politics, sexuality, or other sensitive attributes. Do not invent facts or promise outcomes. Prefer one focused, low-friction observation for the next few days over generic advice. Keep summary under 70 words, priorities max 5, preferences max 5. User introduction: ${JSON.stringify(intro)}`;
  requirePersonalScope(scope,guard);
  // Validate and capture the owned preimage before starting the provider.
  // Never send a new profile prompt when storage already contains an
  // unreadable/corrupt profile; retain it exactly for recovery.
  const {pending,preimage}=await withPersonalContext(scope,guard,current=>{
    const snapshot=readIntroSnapshotLocked(current);
    onPreimage?.(snapshot.raw);
    return {preimage:snapshot.raw,pending:fetch('/api/coach-chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:prompt,moments:[],checkIns:[]})})};
  });
  const finish=(value:unknown)=>withPersonalContext(scope,guard,current=>{
    if(readIntroSnapshotLocked(current).raw!==preimage)throw new PersonalContextStorageError();
    return safeIntroProfileDraft(value,intro,language);
  });
  try{
    const res=await pending;
    if(!res.ok)throw new Error('Profile request failed');
    const payload=await res.json();
    const reply=typeof payload?.reply==='string'?payload.reply:'';
    return await finish(JSON.parse(extractJson(reply)));
  }catch(error){
    if(error instanceof JournalConflict)throw error;
    return finish({});
  }
}

function isStringList(value:unknown):value is string[]{
  return Array.isArray(value)&&value.every(item=>typeof item==='string');
}

function isConfirmedIntroProfile(value:unknown):value is IntroProfile{
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const profile=value as Partial<IntroProfile>;
  const plan=profile.firstPlan;
  return typeof profile.confirmedAt==='number'&&Number.isFinite(profile.confirmedAt)&&
    typeof profile.summary==='string'&&typeof profile.rawIntro==='string'&&
    isStringList(profile.priorities)&&isStringList(profile.preferences)&&
    Boolean(plan&&typeof plan==='object'&&!Array.isArray(plan)&&
      typeof plan.title==='string'&&typeof plan.rationale==='string'&&
      isStringList(plan.focusAreas)&&typeof plan.firstStep==='string'&&
      ['morning','midday','evening'].includes(plan.phase));
}

function readIntroSnapshotLocked(scope:Scope):{raw:string|null;profile:IntroProfile|null}{
  const snapshot=readPersonalContextLocked('intro',scope);
  if(snapshot.raw===null)return {raw:null,profile:null};
  if(!isConfirmedIntroProfile(snapshot.value))throw new PersonalContextStorageError();
  return {raw:snapshot.raw,profile:snapshot.value};
}

export function saveIntroProfile(draft:IntroProfileDraft,scope:Scope|undefined,guard:()=>boolean=()=>true,expectedRaw?:string|null):Promise<IntroProfile>{
  const profile:IntroProfile={...safeIntroProfileDraft(draft,draft.rawIntro),confirmedAt:Date.now()};
  return withPersonalContext(scope,guard,current=>{
    const previous=readIntroSnapshotLocked(current);
    if(expectedRaw!==undefined&&previous.raw!==expectedRaw)throw new PersonalContextStorageError();
    writePersonalContextLocked('intro',current,previous.raw,profile);
    return profile;
  });
}

export function loadIntroProfileLocked(scope:Scope):IntroProfile|null{
  const {profile}=readIntroSnapshotLocked(scope);
  if(!profile)return null;
  const safe=safeIntroProfileDraft(profile,profile.rawIntro);
  return{...safe,confirmedAt:profile.confirmedAt};
}

export function loadIntroProfile(scope:Scope|undefined):Promise<IntroProfile|null>{
  return withPersonalContext(scope,()=>true,loadIntroProfileLocked);
}

/** Dedicated account review must not use the onboarding normalizer, which
 * rebuilds the plan, discards unfamiliar fields and replaces confirmedAt. */
export type AccountProfileFields = Pick<IntroProfile,'summary'|'priorities'|'preferences'>;
export type AccountProfileReview = { raw:string; fields:AccountProfileFields; plan:PersonalFirstPlan };
export type AccountProfileSaveResult =
  | { kind:'saved'|'no-changes'; review:AccountProfileReview }
  | { kind:'invalid'|'conflict'|'unchanged'|'unknown' };

export const ACCOUNT_PROFILE_TEXT_LIMIT=420;
export const ACCOUNT_PROFILE_LIST_LIMIT=5;

function accountReview(raw:string,profile:IntroProfile):AccountProfileReview {
  return {raw,fields:{summary:profile.summary,priorities:[...profile.priorities],preferences:[...profile.preferences]},plan:{
    title:profile.firstPlan.title,rationale:profile.firstPlan.rationale,focusAreas:[...profile.firstPlan.focusAreas],firstStep:profile.firstPlan.firstStep,phase:profile.firstPlan.phase,
  }};
}

export function readAccountProfileReview(scope:Scope|undefined,guard:()=>boolean=()=>true):Promise<AccountProfileReview|null> {
  const valid=()=>scope?.mode==='account'&&guard();
  return withPersonalContext(scope,valid,current=>{
    const snapshot=readIntroSnapshotLocked(current);
    requirePersonalScope(current,valid);
    return snapshot.raw===null||!snapshot.profile?null:accountReview(snapshot.raw,snapshot.profile);
  });
}

function sameList(a:readonly string[],b:readonly string[]):boolean {
  return a.length===b.length&&a.every((item,i)=>item===b[i]);
}
function boundedList(value:unknown):value is string[] {
  return isStringList(value)&&value.length<=ACCOUNT_PROFILE_LIST_LIMIT&&value.every(item=>Boolean(item.trim())&&item.length<=ACCOUNT_PROFILE_TEXT_LIMIT);
}

/** Only explicitly edited fields are validated/changed. Older valid records
 * with longer untouched text are never truncated. No retries or auto merge. */
export function profileReviewPatch(previous:AccountProfileFields,draft:AccountProfileFields):Partial<AccountProfileFields>|null {
  if(typeof draft.summary!=='string'||!isStringList(draft.priorities)||!isStringList(draft.preferences))return null;
  const patch:Partial<AccountProfileFields>={};
  if(draft.summary!==previous.summary) {
    if(draft.summary.length>ACCOUNT_PROFILE_TEXT_LIMIT)return null;
    patch.summary=draft.summary;
  }
  for(const key of ['priorities','preferences'] as const) {
    if(!sameList(draft[key],previous[key])){
      if(!boundedList(draft[key]))return null;
      patch[key]=[...draft[key]];
    }
  }
  return patch;
}

export async function patchAccountProfileReview(scope:Scope|undefined,expectedRaw:string,draft:AccountProfileFields,guard:()=>boolean=()=>true):Promise<AccountProfileSaveResult> {
  const valid=()=>scope?.mode==='account'&&guard();
  try {
    return await withPersonalContext(scope,valid,current=>{
      const previous=readIntroSnapshotLocked(current);
      requirePersonalScope(current,valid);
      if(previous.raw!==expectedRaw||!previous.profile)return {kind:'conflict'};
      const patch=profileReviewPatch(previous.profile,draft);
      if(!patch)return {kind:'invalid'};
      if(!Object.keys(patch).length)return {kind:'no-changes',review:accountReview(previous.raw,previous.profile)};
      // Spread the validated original, never a reconstructed profile. Unknown
      // top-level and nested properties, plan, transcript and timestamp remain.
      const next={...previous.profile,...patch};
      const nextRaw=JSON.stringify(next);
      requirePersonalScope(current,valid);
      const key=personalContextKey('intro',current);
      if(localStorage.getItem(key)!==expectedRaw)return {kind:'conflict'};
      requirePersonalScope(current,valid);
      // A storage implementation may commit and then throw. Only exact
      // readback establishes durable success or known unchanged state.
      try { localStorage.setItem(key,nextRaw); } catch { /* classify below */ }
      try {
        requirePersonalScope(current,valid);
        const actual=localStorage.getItem(key);
        requirePersonalScope(current,valid);
        if(actual===nextRaw)return {kind:'saved',review:accountReview(actual,next)};
        if(actual===expectedRaw)return {kind:'unchanged'};
      } catch { /* after an attempted write the result is unknown */ }
      return {kind:'unknown'};
    });
  } catch { return {kind:'conflict'}; }
}

/** Translate only the known built-in plan labels. An older non-Arabic plan
 * is not newly generated or silently substituted with generic instructions. */
export function accountProfilePlanForDisplay(plan:PersonalFirstPlan,language:AppLanguage):{plan:PersonalFirstPlan;omitted:boolean}{
  const translated=localizeIntroPlanFallback(plan,language);
  if(language!=='ar')return {plan:translated,omitted:false};
  const visible=(value:string)=>!value||isArabicPresentation(value);
  return {plan:{...translated,title:visible(translated.title)?translated.title:'',rationale:visible(translated.rationale)?translated.rationale:'',firstStep:visible(translated.firstStep)?translated.firstStep:'',focusAreas:translated.focusAreas.filter(visible)},
    omitted:!visible(translated.title)||!visible(translated.rationale)||!visible(translated.firstStep)||translated.focusAreas.some(item=>!visible(item))};
}
