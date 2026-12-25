import React from 'react';
import { ArrowLeft, PencilLine, Plus, Trash2 } from 'lucide-react';
import { useLanguage } from '../i18n';
import type { Scope } from '../auth/journalScope';
import { personalContextKey, personalScopeCurrent } from '../auth/personalContext';
import { ACCOUNT_PROFILE_LIST_LIMIT, ACCOUNT_PROFILE_TEXT_LIMIT, accountProfilePlanForDisplay, patchAccountProfileReview, profileReviewPatch, readAccountProfileReview, type AccountProfileFields, type AccountProfileReview } from '../utils/introProfile';

const words={
  en:{title:'My profile',back:'Back',description:'Review the profile you confirmed. Changes here stay on this device for your account; your existing plan stays unchanged.',summary:'About you',priorities:'What matters to you',preferences:'What works for you',plan:'Your confirmed starting plan',step:'First check-in',focus:'Focus areas',phase:'Phase',missing:'No confirmed profile is saved for this account.',start:'Open profile setup',loading:'Opening your profile…',unavailable:'Your profile could not be opened safely. Reload to try again.',reload:'Reload page',empty:'Nothing recorded',edit:'Edit profile',cancel:'Cancel',save:'Save changes',saving:'Saving…',saved:'Profile saved.',noChanges:'No changes made.',unchanged:'Nothing was saved. Your original profile is unchanged. You can try again.',conflict:'Your profile changed or could not be verified. Your draft was not saved. Cancel and reopen the saved profile.',unknown:'The result of the save could not be verified. Reload before editing again.',invalid:'Use up to 420 characters per field, with at most five non-empty items in each list.',add:'Add item',remove:'Remove item',omitted:'Some saved plan text is not available in Arabic. The original plan has not been changed.',phaseNames:{morning:'Morning',midday:'Midday',evening:'Evening'}},
  ar:{title:'ملفي الشخصي',back:'رجوع',description:'راجع الملف الذي اعتمدته. تبقى التعديلات هنا على هذا الجهاز لحسابك، ولا تتغير خطة البداية.',summary:'نبذة عنك',priorities:'ما يهمك',preferences:'ما يناسبك',plan:'خطة البداية المعتمدة',step:'أول تسجيل لك',focus:'مجالات التركيز',phase:'الفترة',missing:'لا يوجد ملف معتمد محفوظ لهذا الحساب.',start:'افتح إعداد الملف',loading:'جارٍ فتح ملفك…',unavailable:'تعذر فتح ملفك بأمان. أعد تحميل الصفحة للمحاولة مجدداً.',reload:'إعادة تحميل الصفحة',empty:'لا توجد معلومات مسجّلة',edit:'عدّل الملف',cancel:'إلغاء',save:'احفظ التعديلات',saving:'جارٍ الحفظ…',saved:'تم حفظ الملف.',noChanges:'لم تُجرَ أي تعديلات.',unchanged:'لم يُحفظ شيء. ملفك الأصلي لم يتغير. يمكنك المحاولة مجدداً.',conflict:'تغيّر ملفك أو تعذر التحقق منه. لم تُحفظ المسودة. ألغِ التعديل وافتح الملف المحفوظ مجدداً.',unknown:'تعذر التحقق من نتيجة الحفظ. أعد تحميل الصفحة قبل التعديل مرة أخرى.',invalid:'استخدم حتى ٤٢٠ حرفاً لكل حقل وخمسة عناصر غير فارغة كحد أقصى في كل قائمة.',add:'أضف عنصراً',remove:'احذف العنصر',omitted:'بعض نصوص الخطة المحفوظة غير متاحة بالعربية. لم تتغير الخطة الأصلية.',phaseNames:{morning:'الصباح',midday:'منتصف اليوم',evening:'المساء'}},
} as const;

type Props={scope:Scope;isCurrentRoute:()=>boolean;onBack:()=>void;onStartIntro:()=>void;onProfileChanged:()=>void};
type ReadState='loading'|'ready'|'missing'|'unavailable'|'unknown';
const button='min-h-11 rounded-xl border border-[#D8D0C4] bg-white px-3 py-2 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]';
const field='w-full min-w-0 resize-y rounded-xl border border-[#D8D0C4] bg-white p-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]';

export function AccountProfileReviewView({scope,isCurrentRoute,onBack,onStartIntro,onProfileChanged}:Props){
  const {language}=useLanguage();
  const c=words[language==='ar'?'ar':'en'];
  const [state,setState]=React.useState<ReadState>('loading');
  const [review,setReview]=React.useState<AccountProfileReview|null>(null);
  const [draft,setDraft]=React.useState<AccountProfileFields|null>(null);
  const [saving,setSaving]=React.useState(false);
  const [feedback,setFeedback]=React.useState<'saved'|'noChanges'|'invalid'|'unchanged'|'conflict'|null>(null);
  const [blocked,setBlocked]=React.useState(false);
  const mounted=React.useRef(false), epoch=React.useRef(0), editing=React.useRef(false), savingRef=React.useRef(false), recoveryBlocked=React.useRef(false);
  const editButton=React.useRef<HTMLButtonElement>(null), summaryInput=React.useRef<HTMLTextAreaElement>(null);
  const focusEdit=React.useRef(false);
  const current=()=>mounted.current&&isCurrentRoute()&&scope.mode==='account'&&personalScopeCurrent(scope);
  const refresh=React.useCallback(async(beginEdit=false)=>{
    const id=++epoch.current;
    editing.current=beginEdit; savingRef.current=false;
    setSaving(false);setBlocked(false);setFeedback(null);setDraft(null);setReview(null);setState('loading');
    const guard=()=>mounted.current&&isCurrentRoute()&&epoch.current===id&&scope.mode==='account'&&personalScopeCurrent(scope);
    try {
      const owned=await readAccountProfileReview(scope,guard);
      if(!guard())return;
      setReview(owned);setState(owned?'ready':'missing');
      editing.current=Boolean(beginEdit&&owned);
      if(beginEdit&&owned)setDraft({...owned.fields,priorities:[...owned.fields.priorities],preferences:[...owned.fields.preferences]});
    } catch { if(guard()){editing.current=false;setState('unavailable')} }
  },[scope,isCurrentRoute]);
  React.useEffect(()=>{
    mounted.current=true;void refresh();
    const storage=(event:StorageEvent)=>{
      if(!personalScopeCurrent(scope)){++epoch.current;editing.current=false;savingRef.current=false;setDraft(null);setReview(null);setState('unavailable');return;}
      if((event.key===personalContextKey('intro',scope)||event.key===null)&&!editing.current&&!savingRef.current&&!recoveryBlocked.current)void refresh();
    };
    window.addEventListener('storage',storage);
    return()=>{mounted.current=false;++epoch.current;editing.current=false;savingRef.current=false;window.removeEventListener('storage',storage)};
  },[scope,refresh]);
  const editingDraft=Boolean(draft);
  React.useLayoutEffect(()=>{
    if(editingDraft)summaryInput.current?.focus();
    else if(focusEdit.current&&state==='ready'){focusEdit.current=false;editButton.current?.focus()}
  },[editingDraft,state]);
  const cancel=()=>{
    ++epoch.current;editing.current=false;savingRef.current=false;focusEdit.current=true;
    void refresh();
  };
  const save=async()=>{
    if(!review||!draft||savingRef.current||blocked||!current())return;
    if(!profileReviewPatch(review.fields,draft)){setFeedback('invalid');return}
    const id=++epoch.current;
    const guard=()=>current()&&epoch.current===id&&editing.current;
    savingRef.current=true;setSaving(true);setFeedback(null);
    const result=await patchAccountProfileReview(scope,review.raw,draft,guard);
    if(!guard())return;
    savingRef.current=false;setSaving(false);
    if(result.kind==='saved'||result.kind==='no-changes'){
      editing.current=false;focusEdit.current=true;setReview(result.review);setDraft(null);setFeedback(result.kind==='saved'?'saved':'noChanges');
      if(result.kind==='saved')onProfileChanged();
    }else if(result.kind==='unknown'){
      recoveryBlocked.current=true;editing.current=false;setDraft(null);setReview(null);setState('unknown');
    }else{
      setFeedback(result.kind);
      if(result.kind==='conflict')setBlocked(true);
    }
  };
  if(scope.mode!=='account'||!personalScopeCurrent(scope))return null;
  const plan=review?accountProfilePlanForDisplay(review.plan,language):null;
  const renderList=(key:'priorities'|'preferences')=>{
    if(!draft)return null;
    return <fieldset className="space-y-2"><legend className="font-bold">{c[key]}</legend>
      {draft[key].map((value,index)=><div key={index} className="flex min-w-0 items-start gap-2">
        <textarea aria-label={`${c[key]} ${index+1}`} data-testid={`account-profile-${key}-${index}`} value={value} rows={2} dir="auto" maxLength={Math.max(value.length,ACCOUNT_PROFILE_TEXT_LIMIT)} disabled={saving||blocked} className={field}
          onChange={event=>setDraft(current=>current?{...current,[key]:current[key].map((item,i)=>i===index?event.target.value:item)}:current)}/>
        <button type="button" className={button} aria-label={`${c.remove} ${index+1} · ${c[key]}`} data-testid={`account-profile-${key}-remove-${index}`} disabled={saving||blocked} onClick={()=>setDraft(current=>current?{...current,[key]:current[key].filter((_,i)=>i!==index)}:current)}><Trash2 size={16} aria-hidden="true"/></button>
      </div>)}
      <button type="button" className={button} data-testid={`account-profile-${key}-add`} disabled={saving||blocked||draft[key].length>=ACCOUNT_PROFILE_LIST_LIMIT} onClick={()=>setDraft(current=>current?{...current,[key]:[...current[key],'']}:current)}><Plus className="inline me-1" size={16} aria-hidden="true"/>{c.add}</button>
    </fieldset>;
  };
  return <section data-testid="account-profile-review" className="mx-auto max-w-xl min-w-0 rounded-[26px] border border-[#E5DAC6] bg-[#FFFDF8] p-4 sm:p-6 text-[#293D34]">
    <button type="button" className={button} onClick={()=>{++epoch.current;onBack()}}><ArrowLeft className="inline me-1 rtl:rotate-180" size={17} aria-hidden="true"/>{c.back}</button>
    <h1 tabIndex={-1} data-testid="account-profile-heading" className="mt-4 text-2xl font-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]">{c.title}</h1>
    <p className="mt-2 text-sm leading-6">{c.description}</p>
    {state==='loading'&&<p role="status" className="mt-5">{c.loading}</p>}
    {state==='missing'&&<div className="mt-5"><p>{c.missing}</p><button type="button" className={button+' mt-3'} onClick={onStartIntro}>{c.start}</button></div>}
    {(state==='unavailable'||state==='unknown')&&<div className="mt-5 rounded-xl bg-amber-50 p-3" role="alert"><p>{state==='unknown'?c.unknown:c.unavailable}</p><button type="button" className={button+' mt-3'} onClick={()=>window.location.reload()}>{c.reload}</button></div>}
    {state==='ready'&&review&&<>
      {draft?<form className="mt-5 space-y-4" onSubmit={event=>{event.preventDefault();void save()}}>
        <label className="block font-bold">{c.summary}<textarea ref={summaryInput} data-testid="account-profile-summary" className={field+' mt-2'} value={draft.summary} dir="auto" rows={4} maxLength={Math.max(draft.summary.length,ACCOUNT_PROFILE_TEXT_LIMIT)} disabled={saving||blocked} onChange={event=>setDraft({...draft,summary:event.target.value})}/></label>
        {renderList('priorities')}{renderList('preferences')}
        <div className="flex flex-wrap gap-2">
          <button type="submit" data-testid="account-profile-save" className={button+' bg-[#293D34] text-white'} disabled={saving||blocked}>{saving?c.saving:c.save}</button>
          <button type="button" data-testid="account-profile-cancel" className={button} onClick={cancel}>{c.cancel}</button>
        </div>
      </form>:<div className="mt-5 space-y-4">
        <section><h2 className="font-bold">{c.summary}</h2><p data-testid="account-profile-summary-value" className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]" dir="auto">{review.fields.summary||c.empty}</p></section>
        {(['priorities','preferences'] as const).map(key=><section key={key}><h2 className="font-bold">{c[key]}</h2>{review.fields[key].length?<ul data-testid={`account-profile-${key}-value`} className="mt-1 list-disc ps-5 space-y-1">{review.fields[key].map((item,i)=><li key={i} className="whitespace-pre-wrap [overflow-wrap:anywhere]" dir="auto">{item}</li>)}</ul>:<p className="mt-1 text-stone-600">{c.empty}</p>}</section>)}
        <button ref={editButton} type="button" className={button} data-testid="account-profile-edit" onClick={()=>void refresh(true)}><PencilLine size={16} className="inline me-1" aria-hidden="true"/>{c.edit}</button>
      </div>}
      {feedback&&<p role={feedback==='saved'||feedback==='noChanges'?'status':'alert'} className="mt-3 rounded-xl bg-[#F0EDE3] p-3" data-testid="account-profile-feedback">{c[feedback]}</p>}
      {plan&&<section data-testid="account-profile-plan" className="mt-5 min-w-0 rounded-xl bg-[#EEF1E8] p-4 space-y-2"><h2 className="font-bold">{c.plan}</h2>
        {plan.plan.title&&<p className="font-semibold [overflow-wrap:anywhere]" dir="auto">{plan.plan.title}</p>}
        {plan.plan.rationale&&<p className="whitespace-pre-wrap [overflow-wrap:anywhere]" dir="auto">{plan.plan.rationale}</p>}
        {plan.plan.focusAreas.length>0&&<><h3 className="text-sm font-bold">{c.focus}</h3><ul className="list-disc ps-5">{plan.plan.focusAreas.map((item,i)=><li key={i} className="[overflow-wrap:anywhere]" dir="auto">{item}</li>)}</ul></>}
        {plan.plan.firstStep&&<><h3 className="text-sm font-bold">{c.step}</h3><p className="[overflow-wrap:anywhere]" dir="auto">{plan.plan.firstStep}</p></>}
        <p className="text-sm font-bold">{c.phase}: {c.phaseNames[plan.plan.phase]}</p>
        {plan.omitted&&<p className="text-sm">{c.omitted}</p>}
      </section>}
    </>}
  </section>;
}
