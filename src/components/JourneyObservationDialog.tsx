import React from 'react';
import type { JourneyObservationAnswer, JourneyObservationError, JourneyObservationSession } from '../utils/journeyObservation';
import { journeyMomentChoices } from '../utils/journeyObservation';
import { journeyAnswerLabels, journeyObservationLabels, journeyObservationPrompts } from '../utils/journeyObservationCopy';

const copy = {
  en: { optional:'Optional. Only choose what you experienced or wanted.', remove:'Remove my answer', cancel:'Cancel', skip:'Skip for now', save:'Save answer', expired:'The time or date changed. Close and reopen this moment.', conflict:'This answer changed or could not be verified. Close, reload and review your journal.', invalid:'This answer is not valid for this moment.', storage:'Your answer was not saved. You can try again.', unknown:'We could not confirm what was saved. Close, reload and review your journal before trying again.' },
  ar: { optional:'اختياري. اختر فقط ما عشته أو رغبت فيه.', remove:'احذف إجابتي', cancel:'إلغاء', skip:'تخطّ الآن', save:'احفظ الإجابة', expired:'تغيّر الوقت أو اليوم. أغلق النافذة وافتح هذه اللحظة من جديد.', conflict:'تغيّرت الإجابة أو تعذّر التحقق منها. أغلق النافذة وأعد تحميل الصفحة وراجع اليوميات.', invalid:'هذه الإجابة غير صالحة لهذه اللحظة.', storage:'لم تُحفظ إجابتك. يمكنك المحاولة مرة أخرى.', unknown:'تعذّر التأكد مما حُفظ. أغلق النافذة وأعد تحميل الصفحة وراجع اليوميات قبل المحاولة.' },
} as const;
const button = 'min-h-11 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-bold text-start focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#87550F] aria-pressed:border-[#87550F] aria-pressed:bg-[#FAEFD8]';
export const JourneyObservationDialog: React.FC<{ session:JourneyObservationSession; locale:'ar'|'en'; onClose:()=>void; onSave:(answer:JourneyObservationAnswer|null)=>Promise<true|JourneyObservationError> }> = ({ session, locale, onClose, onSave }) => {
  const c = copy[locale];
  const baseline = session.baseline?.journeyObservation?.answer ?? null;
  const [answer,setAnswer] = React.useState<JourneyObservationAnswer|null>(baseline);
  const [error,setError] = React.useState<JourneyObservationError|undefined>(session.ambiguous?'conflict':undefined);
  const [saving,setSaving] = React.useState(false);
  const alive = React.useRef(true);
  const dialog = React.useRef<HTMLDialogElement>(null), cancel = React.useRef<HTMLButtonElement>(null);
  const heading = React.useId();
  React.useEffect(() => {
    alive.current = true;
    const previous = document.activeElement;
    const element = dialog.current;
    element?.showModal(); cancel.current?.focus();
    return () => { alive.current = false; if(element?.open) element.close(); if(previous instanceof HTMLElement && previous.isConnected) previous.focus(); };
  }, []);
  const blocked = error === 'unknown' || error === 'conflict' || error === 'expired';
  const save = async () => {
    if (answer === baseline || blocked || saving) return;
    setSaving(true);
    try { const result = await onSave(answer); if (!alive.current) return; if (result === true) onClose(); else setError(result); }
    catch { if (alive.current) setError('unknown'); }
    finally { if (alive.current) setSaving(false); }
  };
  return <dialog ref={dialog} data-testid="journey-observation-dialog" aria-labelledby={heading} onCancel={event=>{event.preventDefault();onClose();}}
    dir={locale==='ar'?'rtl':'ltr'} className="m-auto max-h-[calc(100dvh_-_1rem)] w-[min(calc(100%_-_1rem),30rem)] overflow-auto rounded-3xl border border-[#E5DAC6] bg-[#FFFCF7] p-4 text-[#1E2433] shadow-2xl backdrop:bg-[#202A24]/65">
    <h2 id={heading} className="text-xl font-black">{journeyObservationLabels[locale][session.moment]}</h2>
    <p className="mt-1 text-sm text-stone-600">{c.optional}</p>
    <fieldset disabled={blocked||saving} className="mt-4 grid gap-2"><legend className="mb-2 font-bold">{journeyObservationPrompts[locale][session.moment]}</legend>
      {journeyMomentChoices[session.moment].map(value=><button type="button" key={value} aria-pressed={answer===value} data-testid={`journey-answer-${value}`} className={button} onClick={()=>setAnswer(value)}>{journeyAnswerLabels[locale][value]}</button>)}
      {baseline!==null&&<button type="button" data-testid="journey-answer-remove" aria-pressed={answer===null} className={button} onClick={()=>setAnswer(null)}>{c.remove}</button>}
    </fieldset>
    {error&&<p role="alert" className="mt-3 text-sm font-semibold text-amber-950">{c[error]}</p>}
    <div className="mt-4 flex flex-wrap gap-2"><button ref={cancel} type="button" className={button} onClick={onClose}>{c.cancel}</button><button type="button" className={button} onClick={onClose}>{c.skip}</button><button type="button" data-testid="journey-answer-save" disabled={blocked||saving||answer===baseline} onClick={save} className="min-h-11 rounded-xl bg-[#1E2433] px-4 py-2 text-sm font-bold text-white disabled:opacity-45">{c.save}</button></div>
  </dialog>;
};
