import { DailyCheckIn, FoodMoment } from '../types';

export const MOMENTS_STORAGE_KEY = 'nimmapp_moments_v2';
export const CHECK_INS_STORAGE_KEY = 'nimmapp_checkins_v2';
export type PersistenceFailure = 'quota' | 'storage';
export type CheckInPersistenceFailure = PersistenceFailure | 'partial';

function persistenceFailure(error: unknown): PersistenceFailure {
  return error instanceof DOMException && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
    ? 'quota' : 'storage';
}

export type MomentPersistenceResult =
  | { ok: true }
  | { ok: false; reason: PersistenceFailure; error: unknown };

type CheckInPersistenceResult = MomentPersistenceResult
  | { ok: false; reason: 'partial'; error: unknown; rollbackError: unknown };

export function persistMoments(moments: FoodMoment[], storage?: Pick<Storage, 'setItem'>): MomentPersistenceResult {
  try {
    (storage ?? localStorage).setItem(MOMENTS_STORAGE_KEY, JSON.stringify(moments));
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: persistenceFailure(error), error };
  }
}

// A check-in and its related food moment are one save from the user's perspective.
export function persistCheckIn(
  checkIns: DailyCheckIn[],
  moments: FoodMoment[] | undefined,
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
): CheckInPersistenceResult {
  try {
    const store = storage ?? localStorage;
    const nextCheckIns = JSON.stringify(checkIns);
    const nextMoments = moments === undefined ? undefined : JSON.stringify(moments);
    const previousCheckIns = nextMoments === undefined ? null : store.getItem(CHECK_INS_STORAGE_KEY);
    store.setItem(CHECK_INS_STORAGE_KEY, nextCheckIns);
    if (nextMoments !== undefined) {
      try {
        store.setItem(MOMENTS_STORAGE_KEY, nextMoments);
      } catch (error) {
        // A failed rollback can leave the check-in stored without its companion meal.
        try {
          if (previousCheckIns === null) store.removeItem(CHECK_INS_STORAGE_KEY);
          else store.setItem(CHECK_INS_STORAGE_KEY, previousCheckIns);
        } catch (rollbackError) {
          return { ok: false, reason: 'partial', error, rollbackError };
        }
        return { ok: false, reason: persistenceFailure(error), error };
      }
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: persistenceFailure(error), error };
  }
}

export function getMomentPersistenceMessage(language: string, reason: CheckInPersistenceFailure | 'conflict'): string {
  if (reason === 'conflict') return language === 'ar'
    ? 'تغيّر السجل في نافذة أخرى. لم يُحفظ التعديل. راجع السجل أو أعد تحميل الصفحة قبل المحاولة.'
    : 'The journal changed in another tab or is unavailable. This change was not saved. Review the journal or reload before trying again.';
  const messages: Record<string, Record<CheckInPersistenceFailure, string>> = {
    de: {
      partial: 'Dein Check-in wurde möglicherweise nur teilweise gespeichert. Der Entwurf bleibt offen. Versuche es erneut, bevor du die App schließt.',
      quota: 'Dieser Moment ist noch nicht dauerhaft gespeichert. Dein Browser-Speicher ist voll. Entferne große Fotos oder gib Speicher frei und versuche es erneut.',
      storage: 'Dieser Moment ist noch nicht dauerhaft gespeichert. Bitte versuche es erneut, bevor du die App schließt.',
    },
    fr: {
      partial: "Ton bilan n’a peut-être été enregistré qu’en partie. Ton brouillon reste ouvert. Réessaie avant de fermer l’application.",
      quota: "Ce moment n’est pas encore enregistré durablement. Le stockage du navigateur est plein. Supprime de grandes photos ou libère de l’espace, puis réessaie.",
      storage: "Ce moment n’est pas encore enregistré durablement. Réessaie avant de fermer l’application.",
    },
    ar: {
      partial: 'ربما تم حفظ تسجيلك جزئيًا فقط. مسودتك ما زالت مفتوحة. حاول مرة أخرى قبل إغلاق التطبيق.',
      quota: 'لم يتم حفظ هذه اللحظة بشكل دائم بعد. مساحة تخزين المتصفح ممتلئة. احذف الصور الكبيرة أو حرّر مساحة ثم حاول مرة أخرى.',
      storage: 'لم يتم حفظ هذه اللحظة بشكل دائم بعد. حاول مرة أخرى قبل إغلاق التطبيق.',
    },
    en: {
      partial: 'Your check-in may have been only partially saved. Your draft is still open. Try again before closing the app.',
      quota: 'This moment is not saved permanently yet. Browser storage is full. Remove large photos or free storage, then try again.',
      storage: 'This moment is not saved permanently yet. Try again before closing the app.',
    },
  };
  return (messages[language] ?? messages.en)[reason];
}
