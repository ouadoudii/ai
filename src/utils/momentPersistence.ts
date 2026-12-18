import { DailyCheckIn, FoodMoment } from '../types';

export const MOMENTS_STORAGE_KEY = 'nimmapp_moments_v1';
export const CHECK_INS_STORAGE_KEY = 'nimmapp_checkins_v1';
export type PersistenceFailure = 'quota' | 'storage';

function persistenceFailure(error: unknown): PersistenceFailure {
  return error instanceof DOMException && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
    ? 'quota' : 'storage';
}

export type MomentPersistenceResult =
  | { ok: true }
  | { ok: false; reason: PersistenceFailure; error: unknown };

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
): MomentPersistenceResult {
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
        // Best effort if the browser also blocks the rollback.
        try {
          if (previousCheckIns === null) store.removeItem(CHECK_INS_STORAGE_KEY);
          else store.setItem(CHECK_INS_STORAGE_KEY, previousCheckIns);
        } catch { /* Browser storage became unavailable during the save. */ }
        return { ok: false, reason: persistenceFailure(error), error };
      }
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: persistenceFailure(error), error };
  }
}

export function getMomentPersistenceMessage(language: string, reason: 'quota' | 'storage'): string {
  const messages: Record<string, Record<'quota' | 'storage', string>> = {
    de: {
      quota: 'Dieser Moment ist noch nicht dauerhaft gespeichert. Dein Browser-Speicher ist voll. Entferne große Fotos oder gib Speicher frei und versuche es erneut.',
      storage: 'Dieser Moment ist noch nicht dauerhaft gespeichert. Bitte versuche es erneut, bevor du die App schließt.',
    },
    fr: {
      quota: "Ce moment n’est pas encore enregistré durablement. Le stockage du navigateur est plein. Supprime de grandes photos ou libère de l’espace, puis réessaie.",
      storage: "Ce moment n’est pas encore enregistré durablement. Réessaie avant de fermer l’application.",
    },
    ar: {
      quota: 'لم يتم حفظ هذه اللحظة بشكل دائم بعد. مساحة تخزين المتصفح ممتلئة. احذف الصور الكبيرة أو حرّر مساحة ثم حاول مرة أخرى.',
      storage: 'لم يتم حفظ هذه اللحظة بشكل دائم بعد. حاول مرة أخرى قبل إغلاق التطبيق.',
    },
    en: {
      quota: 'This moment is not saved permanently yet. Browser storage is full. Remove large photos or free storage, then try again.',
      storage: 'This moment is not saved permanently yet. Try again before closing the app.',
    },
  };
  return (messages[language] ?? messages.en)[reason];
}
