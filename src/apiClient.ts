import { momentMetadataForView } from "./utils/momentTags";
import { FoodMoment, DailyCheckIn, NutritionTypeProfile, CoachFeedback, CoachChatMessage } from './types';
import { analyzeNutritionType as fallbackAnalyze } from './utils/nutritionTypeEngine';
import { getCoachChatResponse as fallbackChat } from './utils/coachEngine';
import { appendCoachTurnLocked, readCoachSessionLocked } from './utils/coachSession';
import type { Scope } from './auth/journalScope';
import { requirePersonalScope, withPersonalContext } from './auth/personalContext';
import { coachTextForLocale, resolveAssistantLocale } from './utils/assistantLocale';
import type { UiLanguage } from './utils/uiLanguage';
import type { RegionalMealKnowledge } from './domain/regional-meal-knowledge';

export type VoiceLanguage = 'ar' | 'en' | 'de' | 'fr';
export type VoiceIntent = 'profile_goal' | 'journal' | 'meal' | 'other';

export interface VoiceIntentResult { intent: VoiceIntent; confidence: number; reason?: string; }
export interface VoiceMealEntry { category: string; timeOfDay: string; time: string; mealTitle: string; mealItems: string[]; hungerBefore: number; fullnessAfter: number; }
export interface VoiceWellbeingEntry { timeOfDay: string; energyLevel: number; mood: string; stressLevel: number; waterGlasses: number; note: string; explicitFields?: Array<'energyLevel'|'mood'|'stressLevel'|'waterGlasses'|'note'>; }
export interface VoiceCheckInResult {
  coachFeedback: CoachFeedback;
  extractedData?: { mealTitle?: string; mealItems?: string[]; mealCategory?: string; mealContext?: string; clarificationQuestion?: string; clarificationKind?: 'regional_portion'; regionalMeal?: RegionalMealKnowledge; meals?: VoiceMealEntry[]; sleepHours?: number | null; sleepQuality?: number; wakeFeeling?: string; wakeCount?: number; awakeMinutes?: number; sleepExplicitFields?: Array<'durationHours'|'quality'|'wakeFeeling'|'wakeCount'|'awakeMinutes'>; wellbeingEntries?: VoiceWellbeingEntry[]; energyLevel?: number; mood?: string; hungerBefore?: number; fullnessAfter?: number; };
}

export async function transcribeRecordedAudio(blob:Blob,language:VoiceLanguage,uiLanguage?:UiLanguage):Promise<string>{
  if (!blob.size) throw new Error('Empty audio');
  const contentType=blob.type||'audio/webm';
  const res=await fetch('/api/transcribe-audio',{method:'POST',headers:{'Content-Type':contentType,'X-Voice-Language':language,...(uiLanguage && {'X-UI-Language':uiLanguage})},body:blob});
  if(!res.ok)throw new Error(`Transcription API returned status ${res.status}`);
  const data=await res.json(); const text=typeof data?.text==='string'?data.text.trim():''; if(!text)throw new Error('Empty transcript'); return text;
}

export async function processVoiceCheckIn(transcript:string,timeOfDay:string,userArchetype?:string,requestedLanguage:VoiceLanguage='en'):Promise<VoiceCheckInResult>{
  const language = resolveAssistantLocale(requestedLanguage);
  try { const currentHour=new Date().getHours(); const res=await fetch('/api/voice-checkin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({transcript,timeOfDay,userArchetype,currentHour,language})}); if(!res.ok)throw new Error(`API returned status ${res.status}`); return await res.json(); }
  catch(error) { console.warn('Backend /api/voice-checkin not reachable, using client fallback:',error); const feedback = language==='ar' ? {title:'تسجلات الرسالة الصوتية 💚',message:'سمعتك وسجلت الرسالة. تقدر تصحح التفاصيل يدوياً.',type:'praise' as const,badge:'تسجيل بالصوت',habitScore:92} : {title:'Voice note captured 💚',message:'Thanks for sharing. You can review and correct the details before saving.',type:'praise' as const,badge:'Moment Check-in',habitScore:92}; return {coachFeedback:feedback,extractedData:{}}; }
}

export async function classifyVoiceIntent(transcript:string,requestedLanguage:VoiceLanguage='en'):Promise<VoiceIntentResult>{
  const language = resolveAssistantLocale(requestedLanguage);
  try{ const res=await fetch('/api/voice-intent',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({transcript,language})}); if(!res.ok)throw new Error(`API returned status ${res.status}`); const data=await res.json(); const intent:VoiceIntent=['profile_goal','journal','meal','other'].includes(data?.intent)?data.intent:'other'; const confidence=Math.min(1,Math.max(0,Number(data?.confidence)||0)); return {intent,confidence,reason:typeof data?.reason==='string'?data.reason:''}; }
  catch(error){ console.warn('Backend /api/voice-intent not reachable, leaving voice message in journal flow:',error); return {intent:'other',confidence:0,reason:''}; }
}

export async function fetchServerNutritionArchetype(moments:FoodMoment[],checkIns:DailyCheckIn[]=[]):Promise<NutritionTypeProfile>{return fallbackAnalyze(moments,checkIns);}

const MAX_COACH_CONTEXT_MESSAGES=8;
const MAX_COACH_CONTEXT_TEXT=600;
export function buildCoachConversationContext(messages:CoachChatMessage[]):Array<{role:'user'|'coach';text:string}>{
  return messages.filter((message)=>message.sender==='user'||message.sender==='coach').slice(-MAX_COACH_CONTEXT_MESSAGES).map((message)=>({role:message.sender,text:message.text.trim().slice(0,MAX_COACH_CONTEXT_TEXT)})).filter((message)=>message.text.length>0);
}
export function buildContextualCoachQuery(query: string, messages: CoachChatMessage[], language: UiLanguage = 'ar'): string {
  const context = buildCoachConversationContext(messages);
  if (!context.length) return query;
  const ar = language === 'ar';
  const labels = ar ? { user: 'المستخدم', coach: 'المرشد' } : { user: 'User', coach: 'Coach' };
  const transcript = context.map(message => `${labels[message.role]}: ${message.text}`).join('\n');
  return ar
    ? `سياق المحادثة السابقة:\n${transcript}\n\nالسؤال الحالي:\n${query}`
    : `Previous conversation:\n${transcript}\n\nCurrent question:\n${query}`;
}

export function ensureArabicCoachReply(reply: string, query: string, moments: FoodMoment[]): string {
  return coachTextForLocale(reply, 'ar') ?? fallbackChat(query, moments, 'ar');
}

export async function askGeminiCoach(query: string, moments: FoodMoment[], checkIns: DailyCheckIn[] = [], userArchetype?: string, requestedLanguage?: unknown, scope?: Scope, guard:()=>boolean=()=>true, userMessage?:CoachChatMessage, onStarted?:(messages:CoachChatMessage[])=>void): Promise<string> {
  const language = resolveAssistantLocale(requestedLanguage, 'ar');
  requirePersonalScope(scope,guard);
  // Read only the current owner's durable history, append the new question
  // and start the request under the same ownership lock.
  const {pending}=await withPersonalContext(scope,guard,current=>{
    const turn=userMessage?appendCoachTurnLocked(current,userMessage):null;
    const contextualQuery=buildContextualCoachQuery(query,turn?turn.previous:readCoachSessionLocked(current),language);
    if(turn)onStarted?.(turn.messages);
    requirePersonalScope(current,guard);
    return {pending:fetch('/api/coach-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({query: contextualQuery, moments: moments.map(momentMetadataForView), checkIns, userArchetype, language}),
    })};
  });
  let reply:string;
  try {
    const res=await pending;
    if (!res.ok) throw new Error('Coach request failed');
    const data = await res.json();
    reply=language==='ar'?ensureArabicCoachReply(data?.reply,query,moments):coachTextForLocale(data?.reply,language)??fallbackChat(query,moments,language);
  } catch {
    reply=fallbackChat(query,moments,language);
  }
  return withPersonalContext(scope,guard,current=>{readCoachSessionLocked(current);return reply});
}

export async function fetchFoodAutocomplete(input:{query:string;category:string;language:'en'|'ar';country?:string|null}):Promise<string[]>{
  const query=input.query.trim();if(query.length<2)return[];
  try{const res=await fetch('/api/food-autocomplete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,category:input.category,language:input.language,country:input.country||null})});if(!res.ok)return[];const data=await res.json();return Array.isArray(data?.suggestions)?data.suggestions.filter((v:unknown)=>typeof v==='string').slice(0,5):[];}catch{return[]}
}
