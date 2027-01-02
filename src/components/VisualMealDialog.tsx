import React from 'react';
import { Check, ImagePlus, X } from 'lucide-react';
import type { FoodMoment, MealFullness, MealSelection, MomentCategory } from '../types';
import { useLanguage } from '../i18n';
import { getLocalDateKey } from '../utils/dateKey';
import { getMomentPersistenceMessage } from '../utils/momentPersistence';
import { dishPhotos, getCatalogDish, mealFullnessLabels, mealHungerLabels, mealHungerQuestion, mealHungerPreserved, photoMealTitle, unlistedMealTitle } from '../utils/visualMealCatalog';
import { encodeLocalMealPhoto } from '../utils/localMealPhoto';
import { getMomentCategoryLabel } from '../utils/momentCardCopy';
import { hasMalformedMomentNote, hasMalformedVisualMealHunger, readMomentNote } from '../utils/momentTags';
import { isLevelChoice } from '../utils/visualObservation';

type SaveResult = true | 'quota' | 'storage' | 'partial' | 'conflict';
type Props = {
  initialMoment: FoodMoment | null;
  initialCategory?: MomentCategory | null;
  accountJournal?: boolean;
  onClose: () => void;
  onSave: (data: Omit<FoodMoment, 'id' | 'createdAt'>) => SaveResult | Promise<SaveResult>;
};

const text = {
  ar: {
    add: 'سجّل وجبة', edit: 'عدّل الوجبة', intro: 'اختر صورة الطبق الأقرب إلى وجبتك.',
    meal: 'نوع الوجبة (اختياري)', dishes: 'صور الأطباق', unlisted: 'طبقي ليس هنا',
    ownPhoto: 'صورتي الخاصة', photoLocal: 'تبقى الصورة على هذا الجهاز ولا يتم تحليلها.',
    photoAccount: 'تُحفظ صورتك في يومياتك وقد تتم مزامنتها مع حسابك. ولا تُحلَّل تلقائياً.',
    replacePhoto: 'استبدل الصورة', removePhoto: 'أزل الصورة', preview: 'معاينة صورتك',
    readingPhoto: 'جارٍ تجهيز الصورة…', photoError: 'تعذر فتح الصورة. جرّب صورة أخرى (مثل JPEG أو PNG) أو تابع بدونها.',
    note: 'ملاحظة (اختيارية)', clearNote: 'امسح الملاحظة',
    noteLocal: 'تبقى ملاحظتك في يومياتك على هذا الجهاز ولا تُحلَّل تلقائياً.',
    noteAccount: 'تُحفظ ملاحظتك في يومياتك وقد تتم مزامنتها مع حسابك. ولا تُحلَّل تلقائياً.',
    noteLimit: 'اجعل الملاحظة الجديدة أو المعدَّلة ضمن 600 حرف (قد يُحسب بعض الرموز التعبيرية بحرفين).',
    noteTooLong: 'الملاحظة المعدَّلة تتجاوز 600 حرف. اختصرها قبل الحفظ.',
    notePreserved: 'تم الاحتفاظ بالملاحظة القديمة، ولا يمكن تعديلها بأمان هنا.',
    hungerOptional: '(اختياري)', noHunger: 'بدون إجابة',
    fullness: 'كيف كان شعورك بالشبع؟ (اختياري)', skip: 'تخطَّ', close: 'إغلاق', cancel: 'إلغاء', save: 'احفظ الوجبة',
  },
  en: {
    add: 'Log a meal', edit: 'Edit meal', intro: 'Choose the picture that best matches what you ate.',
    meal: 'Meal type (optional)', dishes: 'Dish pictures', unlisted: 'My dish isn’t here',
    ownPhoto: 'Your own photo', photoLocal: 'Your photo stays on this device and is not analyzed.',
    photoAccount: 'Your photo is saved in your journal and may sync to your account. It is not automatically analyzed.',
    replacePhoto: 'Replace photo', removePhoto: 'Remove photo', preview: 'Preview of your photo',
    readingPhoto: 'Preparing photo…', photoError: 'Could not open this photo. Try a different image (such as JPEG or PNG) or continue without it.',
    note: 'Note (optional)', clearNote: 'Clear note',
    noteLocal: 'Your note stays in your journal on this device and is not automatically analyzed.',
    noteAccount: 'Your note is saved in your journal and may sync to your account. It is not automatically analyzed.',
    noteLimit: 'Keep new or changed notes within 600 characters (some emoji count as two).',
    noteTooLong: 'The changed note exceeds 600 characters. Shorten it before saving.',
    notePreserved: 'The older note is preserved and cannot be safely edited here.',
    hungerOptional: '(optional)', noHunger: 'No answer',
    fullness: 'How full did you feel? (optional)', skip: 'Skip', close: 'Close', cancel: 'Cancel', save: 'Save meal',
  },
};

const mealTypes = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
const choiceStyle = 'min-h-11 min-w-11 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-semibold text-[#1E2433] aria-pressed:border-amber-700 aria-pressed:bg-amber-50 aria-pressed:text-amber-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E2433]';

// Only explicit catalog IDs, an explicit unlisted choice or an existing local
// encoded photo can be saved. A damaged legacy selection is not a dish choice.
const isLocalPhoto = (value: unknown): value is string =>
  typeof value === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
const isMealChoice = (selection: MealSelection | undefined, photo: unknown) =>
  Boolean(getCatalogDish(selection)) || selection?.kind === 'unlisted' ||
  (selection?.kind === 'own-photo' && isLocalPhoto(photo));

type VisualMealNoteDraft = { value: string; edited: boolean; cleared: boolean };
type VisualMealNoteEdit = { kind: 'untouched' | 'clear' | 'too-long' } | { kind: 'replace'; value: string };

// The DOM normalizes CRLF/CR to LF. Compare that presentation, not a coerced
// durable value: merely opening, switching selection or reverting the draft
// must never rewrite a legacy note.
function visualMealNoteText(value: unknown): string {
  return (readMomentNote(value) ?? '').replace(/\r\n?/g, '\n');
}

export function resolveVisualMealNote(original: unknown, draft: VisualMealNoteDraft): VisualMealNoteEdit {
  if (hasMalformedMomentNote(original) || (!draft.cleared && (!draft.edited || draft.value === visualMealNoteText(original)))) return { kind: 'untouched' };
  if (draft.value.length > 600) return { kind: 'too-long' };
  return draft.value.trim() ? { kind: 'replace', value: draft.value } : { kind: 'clear' };
}

export const VisualMealDialog: React.FC<Props> = ({ initialCategory, initialMoment, accountJournal = false, onClose, onSave }) => {
  const { language } = useLanguage();
  const locale = language === 'ar' ? 'ar' : 'en';
  const copy = text[locale];
  const modal = React.useRef<HTMLDialogElement>(null);
  const dismiss = React.useRef<HTMLButtonElement>(null);
  const heading = React.useId();
  const disclosure = React.useId();
  const filePicker = React.useRef<HTMLInputElement>(null);
  const photoRequest = React.useRef(0);
  const hasImportedPhoto = initialMoment?.mealSelection?.kind === 'own-photo';
  const importedPhoto = hasImportedPhoto && isLocalPhoto(initialMoment.imageUrl) ? initialMoment.imageUrl : '';
  const [selection, setSelection] = React.useState<MealSelection | undefined>(() =>
    !hasImportedPhoto && isMealChoice(initialMoment?.mealSelection, '') ? initialMoment?.mealSelection : undefined);
  const [category, setCategory] = React.useState<MomentCategory | undefined>(initialMoment?.category ?? initialCategory ?? undefined);
  const [fullness, setFullness] = React.useState<MealFullness | undefined>(initialMoment?.mealFullness);
  const malformedHunger = Boolean(initialMoment && hasMalformedVisualMealHunger(initialMoment));
  const initialHunger = isLevelChoice(initialMoment?.hungerLevel) ? initialMoment.hungerLevel : undefined;
  // undefined = untouched, null = explicitly unanswered, 1–5 = chosen.
  const [hungerEdit, setHungerEdit] = React.useState<number | null>();
  const hunger = hungerEdit === undefined ? initialHunger : hungerEdit ?? undefined;
  const noteId = React.useId();
  const noteHelp = React.useId();
  const noteIssue = React.useId();
  const malformedNote = hasMalformedMomentNote(initialMoment?.notes);
  // A textarea presents CRLF/CR as LF. Keep the durable value untouched
  // until the user actually changes that presentation or explicitly clears it.
  const originalNote = visualMealNoteText(initialMoment?.notes);
  const [noteDraft, setNoteDraft] = React.useState({ value: originalNote, edited: false, cleared: false });
  const noteEdit = resolveVisualMealNote(initialMoment?.notes, noteDraft);
  const noteTooLong = noteEdit.kind === 'too-long';
  const hasStoredNote = Boolean(initialMoment && Object.prototype.hasOwnProperty.call(initialMoment, 'notes'));

  // Imported bytes are not a selection until the browser has actually decoded
  // them. A syntactically plausible data URL may contain no photograph at all.
  const [photo, setPhoto] = React.useState('');
  const [readingPhoto, setReadingPhoto] = React.useState(Boolean(importedPhoto));
  const [photoError, setPhotoError] = React.useState(Boolean(hasImportedPhoto && !importedPhoto));
  const [saveError, setSaveError] = React.useState<Exclude<SaveResult, true> | null>(null);

  React.useEffect(() => {
    const el = modal.current;
    const previous = document.activeElement;
    if (el && !el.open) el.showModal();
    dismiss.current?.focus();
    return () => {
      photoRequest.current += 1;
      if (el?.open) el.close();
      if (previous instanceof HTMLElement && previous.isConnected && previous !== document.body) {
        previous.focus();
      } else {
        // The first guest CTA, and the edit button in the previous dialog,
        // unmount when this dialog opens. Return focus to their live equivalent.
        requestAnimationFrame(() => {
          if (document.activeElement && document.activeElement !== document.body) return;
          const momentButton = initialMoment?.id && Array.from(
            document.querySelectorAll<HTMLElement>('[data-visual-moment-id]'),
          ).find(button => button.dataset.visualMomentId === initialMoment.id);
          (momentButton || document.querySelector<HTMLElement>('[data-testid="today-visual-meal"]'))?.focus();
        });
      }
    };
  }, [initialMoment?.id]);

  React.useEffect(() => {
    if (!importedPhoto) return;
    const request = ++photoRequest.current;
    const image = new Image();
    image.src = importedPhoto;
    const verify = async () => {
      try {
        await image.decode();
        if (!image.naturalWidth || !image.naturalHeight) throw new Error('Invalid imported photo');
        if (request !== photoRequest.current) return;
        // Preserve the original valid bytes; no re-encoding or persistence here.
        setPhoto(importedPhoto);
        setSelection({ kind: 'own-photo' });
      } catch {
        if (request === photoRequest.current) setPhotoError(true);
      } finally {
        if (request === photoRequest.current) setReadingPhoto(false);
      }
    };
    void verify();
    return () => {
      if (request === photoRequest.current) photoRequest.current += 1;
    };
  }, [importedPhoto]);

  const choose = (next: MealSelection | undefined) => {
    photoRequest.current += 1;
    setReadingPhoto(false);
    setPhotoError(false);
    setPhoto('');
    setSelection(next);
    setSaveError(null);
  };

  const preparePhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    const request = ++photoRequest.current;
    setReadingPhoto(true);
    setPhotoError(false);
    setSaveError(null);
    try {
      const encoded = await encodeLocalMealPhoto(file);
      if (request !== photoRequest.current) return;
      setPhoto(encoded);
      setSelection({ kind: 'own-photo' });
    } catch {
      if (request === photoRequest.current) setPhotoError(true);
    } finally {
      if (request === photoRequest.current) setReadingPhoto(false);
    }
  };

  const saving = React.useRef(false);
  const save = async () => {
    if (saving.current) return;
    if (!selection || !isMealChoice(selection, photo) || readingPhoto || noteTooLong) return;
    const dish = getCatalogDish(selection);
    // This records the day of the entry, not an inferred time of consumption.
    const now = new Date();
    const next: Omit<FoodMoment, 'id' | 'createdAt'> = {
      date: getLocalDateKey(now),
      time: '',
      location: '',
      tags: [],
      title: '',
      label: '',
      category: 'meal',
      imageUrl: '',
      ...initialMoment,
    };
    next.mealSelection = selection;
    next.title = (dish ?? (selection.kind === 'own-photo' ? photoMealTitle : unlistedMealTitle))[locale];
    next.label = '';
    next.category = category ?? 'meal';
    next.imageUrl = selection.kind === 'own-photo' ? photo : '';
    if (!malformedHunger && hungerEdit === null) delete next.hungerLevel;
    else if (!malformedHunger && isLevelChoice(hungerEdit)) next.hungerLevel = hungerEdit;
    if (noteEdit.kind === 'replace') next.notes = noteEdit.value;
    else if (noteEdit.kind === 'clear') delete next.notes;
    if (fullness === undefined) delete next.mealFullness;
    else next.mealFullness = fullness;
    saving.current = true;
    try {
      const result = await onSave(next);
      if (result === true) onClose();
      else setSaveError(result);
    } finally { saving.current = false; }
  };

  return (
    <dialog ref={modal} aria-labelledby={heading} data-testid="visual-meal-dialog"
      className="m-auto max-h-[calc(100dvh_-_1rem)] w-[min(calc(100%_-_1rem),38rem)] max-w-none overflow-auto scroll-pb-24 rounded-[22px] border border-stone-200 bg-[#FFFDF8] p-0 text-[#1E2433] shadow-2xl backdrop:bg-stone-900/65"
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <div className="flex items-start justify-between gap-3 border-b border-stone-200 px-3 py-3 sm:px-5">
        <div>
          <h2 id={heading} className="text-xl font-extrabold tracking-tight">{initialMoment ? copy.edit : copy.add}</h2>
          <p className="mt-1 text-sm leading-relaxed text-stone-600">{copy.intro}</p>
        </div>
        <button ref={dismiss} type="button" aria-label={copy.close} className={choiceStyle} onClick={onClose}><X size={19} aria-hidden="true" /></button>
      </div>
      <div className="space-y-4 px-3 py-3 sm:px-5">
        {accountJournal && <p id={disclosure} data-testid="account-photo-disclosure" className="rounded-xl bg-[#F5F0E7] px-3 py-2 text-xs leading-relaxed text-stone-700">{copy.photoAccount}</p>}
        <fieldset>
          <legend className="mb-2 px-1 text-sm font-bold text-stone-700">{copy.dishes}</legend>
          <div data-testid="visual-dish-grid" className="grid grid-cols-2 items-stretch gap-2 rounded-2xl border border-stone-200 bg-[#FAF7F2] p-2 min-[360px]:grid-cols-3">
            {dishPhotos.map(dish => (
              <button key={dish.id} type="button" data-testid={`visual-dish-${dish.id}`}
                aria-pressed={selection?.kind === 'catalog' && selection.id === dish.id}
                className="relative flex min-w-0 flex-col overflow-hidden rounded-xl border-2 border-stone-200 bg-white text-start text-sm font-bold shadow-xs aria-pressed:border-amber-700 aria-pressed:bg-amber-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E2433]"
                onClick={() => choose({ kind: 'catalog', id: dish.id })}>
                <img src={dish.imageUrl} alt="" width={384} height={384} className="aspect-square w-full object-cover" />
                {selection?.kind === 'catalog' && selection.id === dish.id &&
                  <span data-testid="visual-dish-selected" aria-hidden="true" className="absolute top-1.5 end-1.5 rounded-full border-2 border-white bg-amber-700 p-1 text-white shadow-sm"><Check size={16} strokeWidth={3} /></span>}
                <span className="flex min-h-11 w-full flex-1 items-center px-1.5 py-2 text-xs leading-snug [overflow-wrap:anywhere] sm:px-2 sm:text-sm">{dish[locale]}</span>
              </button>
            ))}
          </div>
          <button type="button" className={`mt-3 w-full ${choiceStyle}`} aria-pressed={selection?.kind === 'unlisted'} onClick={() => choose({ kind: 'unlisted' })}>{copy.unlisted}</button>
        </fieldset>
        <div className="rounded-xl border border-stone-200 bg-white/75 p-3">
          <input ref={filePicker} type="file" data-testid="visual-meal-file" accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif" hidden onChange={preparePhoto} />
          {selection?.kind === 'own-photo' && photo && <img src={photo} alt={copy.preview} data-testid="visual-meal-photo-preview" className="mb-2 max-h-40 w-full rounded-lg bg-stone-100 object-contain" />}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={`inline-flex items-center gap-2 ${choiceStyle}`} disabled={readingPhoto} aria-describedby={accountJournal ? disclosure : undefined} onClick={() => filePicker.current?.click()}>
              <ImagePlus size={17} aria-hidden="true" />{photo ? copy.replacePhoto : copy.ownPhoto}
            </button>
            {photo && <button type="button" className={choiceStyle} onClick={() => choose(undefined)}>{copy.removePhoto}</button>}
          </div>
          {!accountJournal && <p className="mt-2 text-xs leading-relaxed text-stone-600">{copy.photoLocal}</p>}
          {readingPhoto && <p role="status" className="mt-2 text-xs font-bold text-stone-700">{copy.readingPhoto}</p>}
          {photoError && <p role="alert" className="mt-2 text-xs font-bold text-amber-950">{copy.photoError}</p>}
        </div>
        {selection && (
          <>
            <fieldset>
              <legend className="mb-2 text-sm font-bold">{copy.meal}</legend>
              <div className="flex flex-wrap gap-2">
                {mealTypes.map(type => (
                  <button key={type} type="button" className={choiceStyle} aria-pressed={category === type}
                    onClick={() => setCategory(category === type ? undefined : type)}>{getMomentCategoryLabel(type, locale)}</button>
                ))}
                <button type="button" className={choiceStyle} aria-pressed={!category || category === 'meal'} onClick={() => setCategory(undefined)}>{copy.skip}</button>
              </div>
            </fieldset>
            <fieldset data-testid="visual-meal-hunger">
              <legend className="mb-2 text-sm font-bold">{mealHungerQuestion[locale]} {copy.hungerOptional}</legend>
              {malformedHunger
                ? <p data-testid="visual-meal-hunger-preserved" className="text-sm text-stone-700">{mealHungerPreserved[locale]}</p>
                : <div className="flex flex-wrap gap-2">
                    {mealHungerLabels[locale].map((label, index) => {
                      const level = index + 1;
                      return <button key={level} type="button" className={choiceStyle} aria-pressed={hunger === level}
                        onClick={() => setHungerEdit(level)}>{new Intl.NumberFormat(locale).format(level)} · {label}</button>;
                    })}
                    <button type="button" className={choiceStyle} aria-pressed={hunger === undefined} onClick={() => setHungerEdit(null)}>{copy.noHunger}</button>
                  </div>}
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-bold">{copy.fullness}</legend>
              <div className="flex flex-wrap gap-2">
                {(['not-full', 'comfortably-full', 'very-full'] as const).map(value => (
                  <button key={value} type="button" className={choiceStyle} aria-pressed={fullness === value}
                    onClick={() => setFullness(fullness === value ? undefined : value)}>{mealFullnessLabels[locale][value]}</button>
                ))}
                <button type="button" className={choiceStyle} aria-pressed={fullness === undefined} onClick={() => setFullness(undefined)}>{copy.skip}</button>
              </div>
            </fieldset>
            <div className="rounded-xl border border-stone-200 bg-white/75 p-3">
              <label htmlFor={noteId} className="block text-sm font-bold">{copy.note}</label>
              <textarea id={noteId} data-testid="visual-meal-note" rows={3} dir="auto"
                value={malformedNote ? '' : noteDraft.value} disabled={malformedNote}
                aria-invalid={noteTooLong || undefined}
                aria-describedby={malformedNote || noteTooLong ? `${noteHelp} ${noteIssue}` : noteHelp}
                onChange={event => { if (!malformedNote) setNoteDraft({ value: event.target.value, edited: true, cleared: false }); }}
                className="mt-2 block min-h-20 w-full min-w-0 resize-y rounded-xl border border-stone-300 bg-white p-3 text-sm text-[#1E2433] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E2433] disabled:bg-stone-100" />
              <p id={noteHelp} className="mt-2 text-xs leading-relaxed text-stone-600">{accountJournal ? copy.noteAccount : copy.noteLocal} {!malformedNote && copy.noteLimit}</p>
              {malformedNote && <p id={noteIssue} data-testid="visual-meal-note-preserved" className="mt-2 text-sm text-stone-700">{copy.notePreserved}</p>}
              {noteTooLong && <p id={noteIssue} data-testid="visual-meal-note-limit" role="alert" className="mt-2 text-sm font-semibold text-amber-950">{copy.noteTooLong}</p>}
              {!malformedNote && (hasStoredNote || noteDraft.value !== '') && <button type="button" className={`mt-2 ${choiceStyle}`}
                onClick={() => setNoteDraft({ value: '', edited: true, cleared: true })}>{copy.clearNote}</button>}
            </div>
          </>
        )}
        {saveError && <p role="alert" className="text-sm font-semibold text-amber-950">{getMomentPersistenceMessage(locale, saveError)}</p>}
      </div>
      <div className="sticky bottom-0 flex justify-end gap-3 border-t border-stone-200 bg-[#FFFDF8] px-4 py-3 sm:px-6">
        <button type="button" className={choiceStyle} onClick={onClose}>{copy.cancel}</button>
        <button type="button" disabled={!isMealChoice(selection, photo) || readingPhoto || noteTooLong} onClick={save}
          className="min-h-11 rounded-xl bg-[#1E2433] px-5 py-2 text-sm font-bold text-white disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E2433]">{copy.save}</button>
      </div>
    </dialog>
  );
};
