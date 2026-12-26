import React from 'react';
import { ArrowLeft, LogIn, ShieldCheck, UserRound, Utensils } from 'lucide-react';
import { CarySession,loadStoredSession,signInWithPassword,signOut,signUpWithPassword } from '../auth/supabaseAuth';
import { restoreScopeSession, prepareLockedReauthentication, reauthenticateScope, assertScope, validAccountCredential, transitionScope, JOURNAL_SCOPE_KEY, MODE_KEY, SESSION_KEY, JOURNAL_QUARANTINE_KEY, type Scope, type ScopeRestoration } from '../auth/journalScope';
import { GUEST_MEAL_FIRST_KEY, getGuestMealEntry } from '../utils/guestMealEntry';
import { accountGateCopy, englishAccountGateCopy, accountFeedbackText, type AccountFeedbackKey } from './CaryAccountGateCopy';
import { useLanguage } from '../i18n';
import { LanguageChoice } from './LanguagePicker';
export type CaryAccessMode='guest'|'account';
interface Props{initialScope:Scope;children:(p:{accessMode:CaryAccessMode;session:CarySession|null;scope:Scope;openAccount:()=>void;mealFirst:boolean;openFirstMeal:boolean;consumeFirstMeal:()=>void})=>React.ReactNode}
export const CaryAccountGate:React.FC<Props>=({children,initialScope})=>{const {language}=useLanguage();const ar=language==='ar';const c=ar?accountGateCopy:englishAccountGateCopy;const [mode,setMode]=React.useState<CaryAccessMode|null>(initialScope.mode==='guest'?'guest':null);const [scope,setScope]=React.useState(initialScope);const [mealFirst,setMealFirst]=React.useState(()=>{try{return localStorage.getItem(GUEST_MEAL_FIRST_KEY)==='true'}catch{return false}});const [openFirstMeal,setOpenFirstMeal]=React.useState(false);const consumeFirstMeal=React.useCallback(()=>setOpenFirstMeal(false),[]);const [session,setSession]=React.useState<CarySession|null>(null);const [show,setShow]=React.useState(false);const [screen,setScreen]=React.useState<'choice'|'login'|'signup'>(initialScope.mode==='locked-account'?'login':'choice');const [email,setEmail]=React.useState('');const [password,setPassword]=React.useState('');const [busy,setBusy]=React.useState(false);const [messageKey,setMessage]=React.useState<AccountFeedbackKey|null>(null);const [errorKey,setError]=React.useState<AccountFeedbackKey|null>(null);const [emailErrorKey,setEmailError]=React.useState<AccountFeedbackKey|null>(null);const [passwordErrorKey,setPasswordError]=React.useState<AccountFeedbackKey|null>(null);
const message=accountFeedbackText(c,messageKey);const error=accountFeedbackText(c,errorKey);const emailError=accountFeedbackText(c,emailErrorKey);const passwordError=accountFeedbackText(c,passwordErrorKey);
const emailInput=React.useRef<HTMLInputElement>(null);const passwordInput=React.useRef<HTMLInputElement>(null);
React.useEffect(()=>{emailInput.current?.setCustomValidity(emailError);passwordInput.current?.setCustomValidity(passwordError)},[emailError,passwordError,screen]);
const activeSubmission = React.useRef<symbol | null>(null);
// Every gate mode can submit authentication. Invalidate synchronously on
// unmount (including terminal startup/runtime recovery), not just account
// restoration cleanup. A delayed response must not publish credentials
// after this gate has lost authority. StrictMode's initial cleanup is safe:
// no user submission exists until the mounted gate is interactive.
React.useLayoutEffect(() => () => { activeSubmission.current = null; }, []);

const invalidateSubmission = () => {
  activeSubmission.current = null;
  setBusy(false);
};

const [scopeError,setScopeError]=React.useState(false);
const [restoring,setRestoring]=React.useState(initialScope.mode === "account");
const reportScopeError=()=>setScopeError(true);
const applyRestoration=(result:ScopeRestoration)=>{
  invalidateSubmission();
  setScope(result.scope);
  setSession(result.session);
  setMode(result.session?'account':null);
  if(!result.session){setShow(false);setScreen('login');}
};
const refreshPending=React.useRef(false);
React.useEffect(()=>{
  if(scope.mode!=='account')return;
  let active=true;
  const verify=()=>{
    try { assertScope(scope); } catch {
      // Any legacy identity replacement immediately conceals this account.
      // A new-generation reauthentication from some other tab requires reload.
      reportScopeError();return false;
    }
    return true;
  };
  const refresh=()=>{
    if(!verify()||refreshPending.current)return;
    const saved=loadStoredSession();
    if(!saved||typeof saved.expires_at!=='number'||!Number.isFinite(saved.expires_at)||saved.expires_at*1000<Date.now()+60_000){
      refreshPending.current=true;setRestoring(true);
      void restoreScopeSession(scope).then(result=>{if(active)applyRestoration(result)})
        .catch(()=>{if(active)reportScopeError()})
        .finally(()=>{refreshPending.current=false;if(active)setRestoring(false)});
    }
  };
  const storage=(event: StorageEvent)=>{
    if(event.key!==JOURNAL_SCOPE_KEY&&event.key!==MODE_KEY&&event.key!==SESSION_KEY&&event.key!==null)return;
    if(!verify())return;
    if(event.key===SESSION_KEY){
      const saved=loadStoredSession();
      if(validAccountCredential(saved)&&saved.user.id===scope.accountId){
        setSession(previous=>previous?.access_token===saved.access_token&&previous.refresh_token===saved.refresh_token?previous:saved);
      }
    }
  };
  window.addEventListener('storage',storage);
  window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',refresh);
  verify();
  return()=>{active=false;window.removeEventListener('storage',storage);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)};
},[scope]);
React.useEffect(() => {
  if (initialScope.mode !== 'account') return;
  let active=true;
  void (async () => {
    try {
      const result = await restoreScopeSession(initialScope);
      if (!active) return;
      applyRestoration(result);
    } catch { if(active) reportScopeError(); }
    finally { if(active) setRestoring(false); }
  })();
  return () => { active=false; activeSubmission.current = null; };
}, [initialScope]);

const guest=async(direct=false)=>{
  if(busy)return;
  setBusy(true);
  try{
    const next=await transitionScope(scope,'guest',null);
    setScope(next);
    if(direct){try{localStorage.setItem(GUEST_MEAL_FIRST_KEY,'true')}catch{/* continues for this session */}setMealFirst(true);setOpenFirstMeal(true)}
    setMode('guest');setShow(false);
  }catch{reportScopeError()}finally{setBusy(false)}
};
const showScreen = (next: 'choice' | 'login' | 'signup') => {
  invalidateSubmission();
  setError(null);
  setMessage(null);
  setEmailError(null);
  setPasswordError(null);
  setScreen(next);
};

const closeAccount = () => {
  invalidateSubmission();
  setShow(false);
};

const submit = async (event: React.FormEvent) => {
  event.preventDefault();
  if (screen === 'choice' || activeSubmission.current !== null) return;

  const submission = Symbol();
  activeSubmission.current = submission;
  setBusy(true);
  setError(null);
  setMessage(null);
  try {
    const guard=()=>activeSubmission.current===submission;
    const proof = scope.mode==='locked-account'
      ? await prepareLockedReauthentication(scope,guard) : null;
    if (!guard()) return;
    const authenticatedSession = screen === 'login'
      ? await signInWithPassword(email, password)
      : (await signUpWithPassword(email, password)).session;
    if (activeSubmission.current !== submission) return;

    if (authenticatedSession) {
      const next = proof
        ? await reauthenticateScope(scope,authenticatedSession,guard,proof)
        : await transitionScope(scope,'account',authenticatedSession,guard);
      if(activeSubmission.current!==submission)return;
      setScope(next);
      setSession(authenticatedSession);
      setMode('account');
      setShow(false);
    } else {
      showScreen('login');
      setMessage('created');
      setPassword('');
    }
  } catch {
    if (activeSubmission.current === submission) {
      setError(screen==='signup'?'signupFailed':'failed');
    }
  } finally {
    if (activeSubmission.current === submission) invalidateSubmission();
  }
};
const logout=async()=>{if(busy)return;setBusy(true);try{
  const next=await transitionScope(scope,'choice',null);
  setScope(next);setSession(null);setMode(null);setShow(false);setScreen('choice');
  await signOut(session);
}catch{reportScopeError()}finally{setBusy(false)}};
if(scopeError)return <main role="alert" className="p-6">{ar?"تغيّر الحساب أو تعذر الوصول إلى التخزين. أعد تحميل الصفحة قبل المتابعة.":"The account or journal storage changed. Reload this page before continuing."}</main>;
if(restoring)return <main role="status" className="p-6">{c.wait}</main>;
if(!mode||show)return <div className="min-h-screen bg-[#F7F5F0] text-[#252824] px-5 py-10"><div className="max-w-md mx-auto min-h-[80vh] flex flex-col"><div className="flex items-center justify-between"><strong className="font-display font-black text-xl">{ar?'ريثم':'Rhythm'}</strong><LanguageChoice/></div><div className="flex-1 flex flex-col justify-center">{mode&&<button onClick={closeAccount} className="self-start mb-6 flex gap-1 items-center text-xs font-bold text-[#77736B]"><ArrowLeft className={`w-4 h-4 ${ar?'rotate-180':''}`}/>{c.back}</button>}{screen==='choice'?<><h1 className="text-4xl font-display font-black tracking-tight">{c.title}</h1><p className="mt-3 text-sm leading-relaxed text-[#706F68]">{c.intro}</p><div className="mt-7 space-y-3">{session?<div className="rounded-[24px] bg-white border border-[#E4DED4] p-5"><p className="text-xs text-[#8A867E]">{c.signed}</p><strong className="block mt-1 break-all">{session.user.email||c.account}</strong><div className="flex gap-2 mt-4"><button onClick={closeAccount} className="flex-1 rounded-full bg-[#252824] text-white py-3 text-sm font-bold">{c.continue}</button><button onClick={logout} className="rounded-full border border-[#DED8CF] px-4 text-sm font-bold">{c.signout}</button></div></div>:<>{!mode&&<button type="button" disabled={busy} onClick={()=>guest(true)} className="w-full rounded-[24px] bg-[#293D34] text-white p-5 text-start focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48] disabled:opacity-50 disabled:cursor-not-allowed"><Utensils className="w-5 h-5" aria-hidden="true"/><strong className="block mt-3">{c.firstMeal}</strong><span className="block mt-1 text-xs text-white/80">{c.local}</span></button>}<button type="button" disabled={busy} onClick={()=>guest()} className="w-full rounded-[24px] border border-[#E4DED4] bg-white p-5 text-start disabled:opacity-50 disabled:cursor-not-allowed"><ShieldCheck className="w-5 h-5"/><strong className="block mt-3">{c.device}</strong><span className="block mt-1 text-xs text-white/65">{c.local}</span></button><button onClick={()=>showScreen('login')} className="w-full rounded-[24px] bg-white border border-[#E4DED4] p-5 text-start"><LogIn className="w-5 h-5"/><strong className="block mt-3">{c.signin}</strong><span className="block mt-1 text-xs text-[#7C7971]">{c.existing}</span></button><button onClick={()=>showScreen('signup')} className="w-full rounded-[24px] bg-[#EFE9DE] p-5 text-start"><UserRound className="w-5 h-5"/><strong className="block mt-3">{c.create}</strong><span className="block mt-1 text-xs text-[#7C7971]">{c.sync}</span></button></>}</div></>:<>{scope.mode!=='locked-account'&&<button onClick={()=>showScreen('choice')} className="self-start mb-5 min-h-11 flex gap-1 items-center text-xs font-bold text-[#5E5A52] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]"><ArrowLeft className={`w-4 h-4 ${ar?'rotate-180':''}`}/>{c.back}</button>}<h1 className="text-4xl font-display font-black">{screen==='login'?c.welcome:c.create}</h1>{scope.mode==='locked-account'&&<p role="status" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">{ar?'انتهت صلاحية الجلسة أو تعذر التحقق منها. سجلك محفوظ على هذا الجهاز. سجّل الدخول إلى الحساب نفسه لإعادة فتحه.':'Your session could not be verified. Your journal remains on this device. Sign in to the same account to reopen it.'}</p>}<form onSubmit={submit} aria-busy={busy} className="mt-7 space-y-4"><input ref={emailInput} value={email} onChange={e=>{e.currentTarget.setCustomValidity('');setEmailError(null);setEmail(e.target.value)}} onInvalid={e=>{const input=e.currentTarget;const key=input.validity.valueMissing?'emailRequired':'emailInvalid';input.setCustomValidity(accountFeedbackText(c,key));setEmailError(key)}} type="email" required aria-label={c.email} aria-invalid={emailError?true:undefined} aria-describedby={emailError?"account-email-feedback":error?"account-form-feedback":undefined} autoComplete="email" placeholder={c.email} dir="ltr" className="w-full rounded-[18px] border border-[#DED8CF] bg-white px-4 py-4 text-start focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]"/>{emailError&&<p id="account-email-feedback" className="text-sm text-[#544A3E]">{emailError}</p>}<input ref={passwordInput} value={password} onChange={e=>{e.currentTarget.setCustomValidity('');setPasswordError(null);setPassword(e.target.value)}} onInvalid={e=>{const input=e.currentTarget;const key=input.validity.valueMissing?'passwordRequired':'passwordTooShort';input.setCustomValidity(accountFeedbackText(c,key));setPasswordError(key)}} type="password" required minLength={6} aria-label={c.password} aria-invalid={passwordError?true:undefined} aria-describedby={passwordError?"account-password-feedback":error?"account-form-feedback":undefined} autoComplete={screen==='login'?'current-password':'new-password'} placeholder={c.password} dir="ltr" className="w-full rounded-[18px] border border-[#DED8CF] bg-white px-4 py-4 text-start focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]"/>{passwordError&&<p id="account-password-feedback" className="text-sm text-[#544A3E]">{passwordError}</p>}{error&&<div id="account-form-feedback" role="status" aria-live="polite" className="rounded-2xl border border-[#D7C9B2] bg-[#FFF8EB] px-4 py-3 text-sm leading-relaxed text-[#544A3E]"><p className="font-semibold">{error}</p><p className="mt-1">{screen==='signup'?c.signupRecovery:c.recovery}</p></div>}{message&&<p role="status" aria-live="polite" className="rounded-2xl bg-[#E9F0E3] px-4 py-3 text-sm leading-relaxed text-[#354737]">{message}</p>}<button disabled={busy} className="w-full min-h-12 rounded-full bg-[#252824] text-white py-4 font-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]">{busy?c.wait:screen==='login'?c.signin:c.create}</button></form>{scope.mode!=='locked-account'&&<button onClick={()=>showScreen(screen==='login'?'signup':'login')} className="mt-5 text-sm font-bold text-[#706F68]">{screen==='login'?c.newAccount:c.haveAccount}</button>}</>}</div></div></div>;return <>{(()=>{try{return Boolean(localStorage.getItem(JOURNAL_QUARANTINE_KEY))}catch{return false}})()&&<aside role="status" className="p-3 text-xs bg-amber-50 text-amber-950">{ar?"تم الاحتفاظ ببعض الإدخالات المحلية السابقة، لكن تعذّر ربطها بحساب بأمان. لن تُعرض أو تُزامن.":"Some earlier local entries remain on this device but cannot safely be assigned to an account. They are not displayed or synchronized."}</aside>}{children({accessMode:mode,session,scope,...getGuestMealEntry(mode,mealFirst,openFirstMeal),consumeFirstMeal,openAccount:()=>{showScreen('choice');setShow(true)}})}</>}
