import { AmbiguousMomentTags, assertMomentSnapshotWritable } from "../utils/momentTags";
import { useLanguage } from "../i18n";
import React from 'react';
import { CarySession, loadStoredSession } from '../auth/supabaseAuth';
import { assertScope, readJournal, scopedJournal, validAccountCredential, type Scope } from '../auth/journalScope';
import { persistCheckIn } from '../utils/momentPersistence';
import { validMoment, validCheckIn } from '../storageMigration';
import { loadCloudMemory, mergeMemory, saveCloudMemory, withLocalDeletions, CaryMemorySnapshot } from '../auth/caryCloudMemory';

const MOMENTS_KEY = 'nimmapp_moments_v2';
const CHECKINS_KEY = 'nimmapp_checkins_v2';
const BASELINE_KEY = 'nimmapp_cloud_sync_baseline_v2';

function readBaseline(): CaryMemorySnapshot | null {
  const raw = localStorage.getItem(BASELINE_KEY);
  if(raw===null)return null;
  const parsed=JSON.parse(raw) as CaryMemorySnapshot;
  if(!parsed||!Array.isArray(parsed.moments)||!parsed.moments.every(validMoment)||
     !Array.isArray(parsed.checkIns)||!parsed.checkIns.every(validCheckIn))
    throw new Error('Invalid cloud journal baseline');
  return parsed;
}

function writeBaseline(memory: CaryMemorySnapshot) {
  const raw=JSON.stringify({ moments: memory.moments, checkIns: memory.checkIns });
  localStorage.setItem(BASELINE_KEY,raw);
  if(localStorage.getItem(BASELINE_KEY)!==raw)throw new Error('Cloud baseline write not verified');
}

export const CaryCloudMemorySync: React.FC<{ session: CarySession | null; scope: Scope }> = ({ session, scope }) => {
  const syncingRef = React.useRef(false);
  const { language } = useLanguage();
  const [conflictGeneration, setConflictGeneration] = React.useState<string | null>(null);

  const syncNow = React.useCallback(async () => {
    if (!session || syncingRef.current) return;
    syncingRef.current = true;
    try {
      await scopedJournal(scope, async () => {
      if (scope.mode !== 'account' || scope.accountId !== session.user.id) return;
      // A mounted tab may have missed or not yet processed the storage event
      // from another tab's serialized token refresh. Always choose the latest
      // same-owner credential only after taking the journal lock.
      const currentSession=loadStoredSession();
      if(!validAccountCredential(currentSession)||currentSession.user.id!==scope.accountId)throw new Error('Current account credential unavailable');
      // A local identity conflict is known before any network request.
      assertMomentSnapshotWritable(readJournal().moments);
      const networkTimeout = AbortSignal.timeout(10_000);
      const remote = await loadCloudMemory(currentSession, networkTimeout);
      assertScope(scope);
      const baseline=readBaseline();
      if (baseline) assertMomentSnapshotWritable(baseline.moments);
      // An intentional deletion writes a durable array (including []). A
      // missing key with known baseline records is ambiguous storage loss,
      // not evidence that the user deleted these records.
      if((baseline?.moments.length&&localStorage.getItem(MOMENTS_KEY)===null)||
         (baseline?.checkIns.length&&localStorage.getItem(CHECKINS_KEY)===null))
        throw new Error('Local journal key missing with nonempty cloud baseline');
      const local = withLocalDeletions(readJournal(), baseline);
      const merged = mergeMemory(local, remote || { moments: [], checkIns: [] });
      const visibleMerged = { moments: merged.moments, checkIns: merged.checkIns };
      const localVisible = { moments: local.moments, checkIns: local.checkIns };
      const localPayload = JSON.stringify(localVisible);
      const payload = JSON.stringify(visibleMerged);

      await saveCloudMemory(currentSession, merged, networkTimeout);
      assertScope(scope);
      if (payload !== localPayload) {
        const result=persistCheckIn(visibleMerged.checkIns,visibleMerged.moments);
        if(result.ok===false)throw result.error;
        const readback=readJournal();
        if(JSON.stringify(readback.moments)!==JSON.stringify(visibleMerged.moments)||JSON.stringify(readback.checkIns)!==JSON.stringify(visibleMerged.checkIns)) throw new Error('Journal write not verified');
        // Same-document writes do not fire a storage event.
        window.dispatchEvent(new Event('rhythm-journal-updated'));
      }
      writeBaseline(visibleMerged);
      setConflictGeneration(previous => previous === scope.generation ? null : previous);
      });
    } catch (error) {
      if (error instanceof AmbiguousMomentTags) setConflictGeneration(scope.generation);
      console.warn('Cary cloud sync skipped', error);
    } finally {
      syncingRef.current = false;
    }
  }, [session?.access_token, session?.user.id, scope]);

  React.useEffect(() => {
    if (!session) return;
    void syncNow();
    const onStorage = (event: StorageEvent) => {
      if (event.key === MOMENTS_KEY || event.key === CHECKINS_KEY) void syncNow();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') void syncNow();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('rhythm-journal-saved', syncNow);
    document.addEventListener('visibilitychange', onVisibility);
    const timer = window.setInterval(syncNow, 15_000);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('rhythm-journal-saved', syncNow);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(timer);
    };
  }, [session, syncNow]);

  if (!session || scope.mode !== 'account' || session.user.id !== scope.accountId || conflictGeneration !== scope.generation) return null;
  return <aside role="status" data-testid="cloud-journal-tags-conflict" className="p-3 text-xs bg-amber-50 text-amber-950">
    {language === 'ar'
      ? 'توقفت المزامنة مؤقتًا بسبب إدخالات قديمة تحمل المعرّف نفسه ولا يمكن دمجها بأمان. سجلك المحلي محفوظ. صدّر بياناتك قبل معالجة التعارض.'
      : 'Cloud sync is paused because older meal entries share an identity and cannot be merged safely. Your local journal is preserved. Export your data before resolving the conflict.'}
  </aside>;
};
