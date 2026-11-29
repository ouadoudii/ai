import React from 'react';
import { Check, ImagePlus, X } from 'lucide-react';
import type { FoodMoment, MealFullness, MealSelection, MomentCategory } from '../types';
import { useLanguage } from '../i18n';
import { getLocalDateKey } from '../utils/dateKey';
import { getMomentPersistenceMessage } from '../utils/momentPersistence';
import { dishPhotos, getCatalogDish, mealFullnessLabels, photoMealTitle, unlistedMealTitle } from '../utils/visualMealCatalog';
import { encodeLocalMealPhoto } from '../utils/localMealPhoto';
import { getMomentCategoryLabel } from '../utils/momentCardCopy';

type SaveResult = true | 'quota' | 'storage';
type Props = {
  initialMoment: FoodMoment | null;
  initialCategory?: MomentCategory | null;
  onClose: () => void;
  onSave: (data: Omit<FoodMoment, 'id' | 'createdAt'>) => SaveResult;
};

const text = {
  ar: {
    add: 'سجّل وجبة', edit: 'عدّل الوجبة', intro: 'اختر صورة الطبق الأقرب إلى وجبتك.',
    meal: 'نوع الوجبة (اختياري)', dishes: 'صور الأطباق', unlisted: 'طبقي ليس هنا',
    ownPhoto: 'صورتي الخاصة', photoLocal: 'تبقى الصورة على هذا الجهاز ولا يتم تحليلها.',
    replacePhoto: 'استبدل الصورة', removePhoto: 'أزل الصورة', preview: 'معاينة صورتك',
    readingPhoto: 'جارٍ تجهيز الصورة…', photoError: 'تعذر فتح الصورة. جرّب صورة أخرى (مثل JPEG أو PNG) أو تابع بدونها.',
    fullness: 'كيف كان شعورك بالشبع؟ (اختياري)', skip: 'تخطَّ', close: 'إغلاق', cancel: 'إلغاء', save: 'احفظ الوجبة',
  },
  en: {
    add: 'Log a meal', edit: 'Edit meal', intro: 'Choose the picture that best matches what you ate.',
    meal: 'Meal type (optional)', dishes: 'Dish pictures', unlisted: 'My dish isn’t here',
    ownPhoto: 'Your own photo', photoLocal: 'Your photo stays on this device and is not analyzed.',
    replacePhoto: 'Replace photo', removePhoto: 'Remove photo', preview: 'Preview of your photo',
    readingPhoto: 'Preparing photo…', photoError: 'Could not open this photo. Try a different image (such as JPEG or PNG) or continue without it.',
    fullness: 'How full did you feel? (optional)', skip: 'Skip', close: 'Close', cancel: 'Cancel', save: 'Save meal',
  },
};

const mealTypes = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
const choiceStyle = 'min-h-11 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-semibold text-stone-800 aria-pressed:border-[#526B48] aria-pressed:bg-[#E6EFE0] aria-pressed:text-[#33442E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]';

export const VisualMealDialog: React.FC<Props> = ({ initialCategory, initialMoment, onClose, onSave }) => {
  const { language } = useLanguage();
  const locale = language === 'ar' ? 'ar' : 'en';
  const copy = text[locale];
  const modal = React.useRef<HTMLDialogElement>(null);
  const dismiss = React.useRef<HTMLButtonElement>(null);
  const heading = React.useId();
  const filePicker = React.useRef<HTMLInputElement>(null);
  const photoRequest = React.useRef(0);
  const [selection, setSelection] = React.useState<MealSelection | undefined>(initialMoment?.mealSelection);
  const [category, setCategory] = React.useState<MomentCategory | undefined>(initialMoment?.category ?? initialCategory ?? undefined);
  const [fullness, setFullness] = React.useState<MealFullness | undefined>(initialMoment?.mealFullness);
  const [photo, setPhoto] = React.useState(initialMoment?.mealSelection?.kind === 'own-photo' ? initialMoment.imageUrl : '');
  const [readingPhoto, setReadingPhoto] = React.useState(false);
  const [photoError, setPhotoError] = React.useState(false);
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

  const save = () => {
    if (!selection || readingPhoto) return;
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
    if (fullness === undefined) delete next.mealFullness;
    else next.mealFullness = fullness;
    const result = onSave(next);
    if (result === true) onClose();
    else setSaveError(result);
  };

  return (
    <dialog ref={modal} aria-labelledby={heading} data-testid="visual-meal-dialog"
      className="m-auto max-h-[calc(100dvh_-_1rem)] w-[min(calc(100%_-_1rem),38rem)] max-w-none overflow-auto rounded-[22px] border border-stone-200 bg-[#FFFDF8] p-0 text-stone-900 shadow-2xl backdrop:bg-stone-900/65"
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <div className="flex items-start justify-between gap-3 border-b border-stone-200 px-4 py-4 sm:px-6">
        <div>
          <h2 id={heading} className="text-2xl font-black">{initialMoment ? copy.edit : copy.add}</h2>
          <p className="mt-1 text-sm text-stone-600">{copy.intro}</p>
        </div>
        <button ref={dismiss} type="button" aria-label={copy.close} className={choiceStyle} onClick={onClose}><X size={19} aria-hidden="true" /></button>
      </div>
      <div className="space-y-4 px-4 py-4 sm:px-6">
        <fieldset>
          <legend className="sr-only">{copy.dishes}</legend>
          <div className="grid grid-cols-2 gap-3">
            {dishPhotos.map(dish => (
              <button key={dish.id} type="button" data-testid={`visual-dish-${dish.id}`}
                aria-pressed={selection?.kind === 'catalog' && selection.id === dish.id}
                className="relative overflow-hidden rounded-2xl border-2 border-stone-200 bg-white text-start text-sm font-bold aria-pressed:border-[#526B48] aria-pressed:bg-[#E6EFE0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]"
                onClick={() => choose({ kind: 'catalog', id: dish.id })}>
                <img src={dish.imageUrl} alt="" width={384} height={384} className="aspect-[4/3] w-full object-cover" />
                {selection?.kind === 'catalog' && selection.id === dish.id &&
                  <span className="absolute top-2 end-2 rounded-full bg-[#526B48] p-1 text-white"><Check size={18} aria-hidden="true" /></span>}
                <span className="block min-h-11 p-2">{dish[locale]}</span>
              </button>
            ))}
          </div>
          <button type="button" className={`mt-3 w-full ${choiceStyle}`} aria-pressed={selection?.kind === 'unlisted'} onClick={() => choose({ kind: 'unlisted' })}>{copy.unlisted}</button>
        </fieldset>
        <div className="rounded-xl border border-stone-200 bg-white/75 p-3">
          <input ref={filePicker} type="file" data-testid="visual-meal-file" accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif" hidden onChange={preparePhoto} />
          {selection?.kind === 'own-photo' && photo && <img src={photo} alt={copy.preview} data-testid="visual-meal-photo-preview" className="mb-2 max-h-40 w-full rounded-lg bg-stone-100 object-contain" />}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={`inline-flex items-center gap-2 ${choiceStyle}`} disabled={readingPhoto} onClick={() => filePicker.current?.click()}>
              <ImagePlus size={17} aria-hidden="true" />{photo ? copy.replacePhoto : copy.ownPhoto}
            </button>
            {photo && <button type="button" className={choiceStyle} onClick={() => choose(undefined)}>{copy.removePhoto}</button>}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-stone-600">{copy.photoLocal}</p>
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
          </>
        )}
        {saveError && <p role="alert" className="text-sm font-semibold text-amber-950">{getMomentPersistenceMessage(locale, saveError)}</p>}
      </div>
      <div className="sticky bottom-0 flex justify-end gap-3 border-t border-stone-200 bg-[#FFFDF8] px-4 py-3 sm:px-6">
        <button type="button" className={choiceStyle} onClick={onClose}>{copy.cancel}</button>
        <button type="button" disabled={!selection || readingPhoto} onClick={save}
          className="min-h-11 rounded-xl bg-[#395332] px-5 py-2 text-sm font-bold text-white disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]">{copy.save}</button>
      </div>
    </dialog>
  );
};
