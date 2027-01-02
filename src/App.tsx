import { AmbiguousMomentTags, assertMomentIdentityWritable, momentMetadataForView, preserveMalformedMomentNote, preserveMomentTags, readMomentTags } from "./utils/momentTags";
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { arabicGeneratedCopy } from "./utils/momentCardCopy";
import React from "react";
import { Camera, CalendarDays, Mic2, MessageSquare, Plus } from "lucide-react";
import { PersonalPlanHomeCard } from "./components/PersonalPlanHomeCard";
import { shouldUseFullDayVoiceRecap, voiceHomePrompt } from "./utils/voiceHomePrompt";
import { FoodMoment, ActiveTab, DailyCheckIn, TimeOfDayPhase } from "./types";
import { Header } from "./components/Header";
import { LanguageChoice, PersonalDataExportButton } from "./components/LanguagePicker";
import { VisualMealDialog } from "./components/VisualMealDialog";
import { VisualSleepEnergyDiscoveries } from "./components/VisualSleepEnergyDiscoveries";
import { eligibleGuestSleepEnergyCheckIns, getGuestSleepEnergy } from "./utils/guestSleepEnergy";
import { JourneyObservationDialog } from "./components/JourneyObservationDialog";
import { isJourneyObservationRow, isVisualCheckIn, visualSlot } from './utils/visualObservation';
import type { JourneyNamespace } from './utils/journeyNamespace';
import { isJourneyObservationMoment, journeyMomentAvailable, readJourneyObservation, saveJourneyObservation, type JourneyObservationSession, type JourneyObservationMoment } from "./utils/journeyObservation";
import { VisualCheckInDialog } from "./components/VisualCheckInDialog";
import { canSelectJourneyStep, getJourneySelection, isJourneyCheckInTarget, type JourneyCheckInTarget, type JourneyMode } from "./utils/guestDayJourney";
import { equalVisualJournalRaw, getVisualCheckInSession, readVisualJournalRaw, saveVisualCheckIn, type VisualJournalRaw, type VisualCheckInDelta, type VisualCheckInSession } from "./utils/visualCheckIn";
import { VisualMealToday } from "./components/VisualMealToday";
import { visualMealImage, visualMealTitle } from "./utils/visualMealCatalog";
import { MobileBottomNav } from "./components/MobileBottomNav";
import { AddMomentModal } from "./components/AddMomentModal";
import { MomentDetailModal, copyMealShareText } from "./components/MomentDetailModal";
import { TodayHomeView } from "./components/TodayHomeView";
import { DailyCheckInModal } from "./components/DailyCheckInModal";
import { CatchUpMiddayCheckInModal } from "./components/CatchUpMiddayCheckInModal";
import { NutritionTypeAnalysisView } from "./components/NutritionTypeAnalysisView";
import { FoodCalendarView } from "./components/FoodCalendarView";
import { FoodCoachView } from "./components/FoodCoachView";
import { CaptureChoiceModal } from "./components/CaptureChoiceModal";
import { VoiceCaptureModal } from "./components/VoiceCaptureModal";
import { VoiceFirstEntryOverlay } from "./components/VoiceFirstEntryOverlay";
import { ProfileIntroModal } from "./components/ProfileIntroModal";
import { classifyVoiceIntent, processVoiceCheckIn } from "./apiClient";
import { getLocalDateKey } from "./utils/dateKey";
import { getLateNightEveningTarget } from "./utils/lateNightEveningCatchUp";
import { useLocalNow } from "./utils/useLocalNow";
import { AccountHistoryView } from "./components/AccountHistoryView";
import { AccountInsightsOverview } from "./components/AccountInsightsOverview";
import { accountHistoryAllowed, historyMealForSelection } from "./utils/accountHistory";
import { currentAccountJourneyFocus, sameAccountJourneyFocus, type AccountJourneyFocus } from "./utils/accountJourneyFocus";
import { AccountProfileReviewView } from "./components/AccountProfileReviewView";
import { AccountDayExtras } from "./components/AccountDayExtras";
import { getGuestTodayReview, getGuestDayReviews } from "./utils/guestDayReview";
import { countInsightsObservedDays } from "./utils/insightsObservedDays";
import { getDishPhoto } from "./utils/dishPhoto";
import { getCheckInMomentCopy } from "./utils/checkInMomentLocalization";
import {
  CHECKIN_SOURCE_TAG,
  assertMomentSourceWritable,
  reconcileCheckInFromMomentEdit,
  reconcileCheckInMoments,
} from "./utils/checkInMomentState";
import { createEntityId } from "./utils/entityId";
import { localizeCheckInMoment } from "./utils/localizeCheckInMoment";
import { getCurrentPhase, isPhaseAvailable } from "./utils/phaseAvailability";
import {
  CHECK_INS_STORAGE_KEY as STORAGE_KEY_CHECKINS,
  getMomentPersistenceMessage,
  persistCheckIn,
  persistMoments,
} from "./utils/momentPersistence";
import { trackUx } from "./utils/uxAnalytics";
import { buildVoiceJournalEntries } from "./utils/voiceJournalApply";
import {
  mergeVoiceCheckIns,
  mergeVoiceMoments,
} from "./utils/voiceJournalState";
import { getVoiceBackDestination } from "./utils/voiceBackNavigation";
import { createVoiceSubmissionSession } from "./utils/voiceSubmissionSession";
import { useLanguage } from "./i18n";
import { repeatMeal } from "./utils/repeatMeal";
import { buildDiscoveryCoachDraft } from "./utils/discoveryCoachDraft";
import { assertScope, JournalConflict, readJournal, scopedJournal, type Scope, JOURNAL_SCOPE_KEY } from "./auth/journalScope";
import { loadIntroProfile, loadIntroProfileLocked, type IntroProfile } from "./utils/introProfile";
import { personalScopeCurrent, withPersonalContext } from "./auth/personalContext";
import type { CaryMemorySnapshot } from "./auth/caryCloudMemory";
import type { CheckInPersistenceFailure } from "./utils/momentPersistence";

const STORAGE_KEY = "nimmapp_moments_v2";
const SEEDED_CHECKIN_IDS = new Set(["checkin-1", "checkin-2", "checkin-3"]);
const regularCheckIn = (row: DailyCheckIn) => !SEEDED_CHECKIN_IDS.has(row.id) && !isJourneyObservationRow(row) && !isVisualCheckIn(row);

export default function App({
  scope,
  mealFirst = false,
  openFirstMeal = false,
  consumeFirstMeal,
}: {
  scope?: Scope;
  mealFirst?: boolean;
  openFirstMeal?: boolean;
  consumeFirstMeal?: () => void;
} = {}) {
  const { language, t } = useLanguage();
  const [moments, setMoments] = React.useState<FoodMoment[]>([]);
  const [introProfile,setIntroProfile]=React.useState<IntroProfile|null>(null);
  const [introStorageError,setIntroStorageError]=React.useState(false);
  const [journalReady,setJournalReady]=React.useState(!scope);
  const [journalReadable,setJournalReadable]=React.useState(!scope);
  const historyReadable=React.useRef(journalReadable);historyReadable.current=journalReadable;
  const accountJourney = scope?.mode === "account";
  const [,refreshAccountFocus]=React.useReducer((n:number)=>n+1,0);
  // The account view and its callbacks must share one render clock. Read the
  // actual clock on every render, including data saves between minute ticks.
  useLocalNow(accountJourney);
  const accountRenderNow = new Date();
  const accountRenderDate = getLocalDateKey(accountRenderNow);
  const photoJourney = mealFirst || accountJourney;
  const journeyNamespace: JourneyNamespace = accountJourney ? "account" : "guest";
  const [checkIns, setCheckIns] = React.useState<DailyCheckIn[]>([]);
  const [momentPersistenceError, setMomentPersistenceError] = React.useState<CheckInPersistenceFailure | "conflict" | null>(null);
  const updateJournal = React.useCallback((next: CaryMemorySnapshot) => {
    setMoments(next.moments);
    setCheckIns(next.checkIns);
  }, []);
  React.useEffect(() => {
    if (!scope) return;
    let active = true;
    const sync = () => {
      void scopedJournal(scope, () => {
        if (active) {updateJournal(readJournal());setJournalReadable(true);try{setIntroProfile(loadIntroProfileLocked(scope));setIntroStorageError(false)}catch{setIntroProfile(null);setIntroStorageError(true)}setJournalReady(true);}
      }).catch(() => { if (active) {setMomentPersistenceError("conflict");setJournalReadable(false);setIntroProfile(null);setIntroStorageError(true);setJournalReady(true);} });
    };
    sync();
    const storage = (event: StorageEvent) => {
      if(!personalScopeCurrent(scope))setIntroProfile(null);
      if (event.key === STORAGE_KEY || event.key === STORAGE_KEY_CHECKINS || event.key === JOURNAL_SCOPE_KEY || event.key === "cary_access_mode_v1" || event.key === "cary_auth_session_v1" || event.key?.startsWith("rhythm_intro_profile_v2:") || event.key === null) sync();
    };
    window.addEventListener("storage", storage);
    window.addEventListener("rhythm-journal-updated", sync);
    return () => {
      active = false;
      window.removeEventListener("storage", storage);
      window.removeEventListener("rhythm-journal-updated", sync);
    };
  }, [scope, updateJournal]);
  const mutateJournal = async (
    mutate: (durable: CaryMemorySnapshot) => CaryMemorySnapshot,
    guard: () => boolean = () => true,
    committed: () => void = () => undefined,
    partial?: (before:CaryMemorySnapshot, attempted:CaryMemorySnapshot) => void,
    forceCombined = false,
  ): Promise<true | CheckInPersistenceFailure | "conflict"> => {
    try {
      return await scopedJournal(scope, () => {
        if (!guard()) return "conflict";
        const durable = readJournal();
        const next = mutate(durable);
        const changedMoments = JSON.stringify(durable.moments) !== JSON.stringify(next.moments);
        const changedCheckIns = JSON.stringify(durable.checkIns) !== JSON.stringify(next.checkIns);
        const result = changedCheckIns || (forceCombined && changedMoments) ? persistCheckIn(next.checkIns, changedMoments ? next.moments : undefined)
          : changedMoments ? persistMoments(next.moments) : { ok: true as const };
        if (result.ok === false) {
          if(result.reason==='partial'){try{partial?.(durable,next)}catch{/* Warning remains partial even if readback is unavailable. */}}
          return result.reason;
        }
        const observed=readJournal();
        if(JSON.stringify(observed.moments)!==JSON.stringify(next.moments)||JSON.stringify(observed.checkIns)!==JSON.stringify(next.checkIns)) return "storage";
        // Keep dependent UI changes in the same commit render as durable rows.
        // In particular, deleting a selected meal must release its inert dialog
        // before the journal restores focus to the surviving review control.
        committed();
        updateJournal(observed);
        window.dispatchEvent(new Event("rhythm-journal-saved"));
        return true;
      });
    } catch (error) { return error instanceof JournalConflict || error instanceof AmbiguousMomentTags ? "conflict" : "storage"; }
  };
  const requireCurrent = <T extends { id: string },>(rows: T[], record: T): T => {
    const current = rows.find(row => row.id === record.id);
    if (!current || JSON.stringify(current) !== JSON.stringify(record)) throw new JournalConflict();
    return current;
  };
  const localizedMoments = React.useMemo(
    () => moments.map((moment) => moment.mealSelection
      ? { ...momentMetadataForView(moment), title: visualMealTitle(moment, language), imageUrl: visualMealImage(moment) }
      : momentMetadataForView(localizeCheckInMoment(moment, language))),
    [moments, language],
  );

  // Presentation only; App is keyed by journal scope generation. Never write
  // a mode preference to the journal or derive one from recorded answers.
  const [journeyMode, setJourneyMode] = React.useState<JourneyMode>("standard");
  const journeyModeRef = React.useRef<JourneyMode>("standard");
  const [activeTab, setActiveTab] = React.useState<ActiveTab>("today");
  const accountFocusEpoch=React.useRef(0);
  const accountFocusRequest=React.useRef(0);
  const accountFocusReportOrigin=React.useRef(false);
  const insightsRouteActive=React.useRef(false),insightsRouteEpoch=React.useRef(0);
  const insightsRenderEpoch=insightsRouteEpoch.current;
  const insightsRouteCurrent=React.useCallback(()=>insightsRouteActive.current&&insightsRouteEpoch.current===insightsRenderEpoch,[insightsRenderEpoch]);
  const [initialHistoryDate,setInitialHistoryDate]=React.useState<string|null>(null);
  const historyRouteActive=React.useRef(false);
  const historyRouteEpoch=React.useRef(0);
  const historyRouteRenderEpoch=historyRouteEpoch.current;
  const historyRouteCurrent=React.useCallback(()=>historyRouteActive.current&&historyRouteEpoch.current===historyRouteRenderEpoch,[historyRouteRenderEpoch]);
  const profileRouteActive = React.useRef(false);
  const profileReturnTab = React.useRef<ActiveTab>("today");
  const profileRouteCurrent = React.useCallback(()=>profileRouteActive.current,[]);
  const [initialJournalReviewDate, setInitialJournalReviewDate] = React.useState<string | null>(null);
  const [initialGuestReviewDate, setInitialGuestReviewDate] = React.useState<string | null>(null);
  const [guestReviewFromToday, setGuestReviewFromToday] = React.useState(false);
  const [coachDraft, setCoachDraft] = React.useState("");
  const [isCaptureOpen, setIsCaptureOpen] = React.useState(false);
  const [isVoiceCaptureOpen, setIsVoiceCaptureOpen] = React.useState(false);
  const [isProfileOnboardingVoice, setIsProfileOnboardingVoice] =
    React.useState(false);
  const [isProfileIntroOpen, setIsProfileIntroOpen] = React.useState(false);
  const [profileIntroTranscript, setProfileIntroTranscript] =
    React.useState("");
  const [isAddModalOpen, setIsAddModalOpen] = React.useState(openFirstMeal && !mealFirst);
  const [isVisualMealOpen, setIsVisualMealOpen] = React.useState(openFirstMeal && mealFirst);
  React.useEffect(() => {
    if (openFirstMeal) consumeFirstMeal?.();
  }, [openFirstMeal, consumeFirstMeal]);
  type VisualSession = VisualCheckInSession & { energyOnlyAt?: Date; journeyTarget?: JourneyCheckInTarget; routeMode?:JourneyMode; initialConflict?:boolean };
  const [visualCheckIn, setVisualCheckIn] = React.useState<(VisualSession & { epoch: number }) | null>(null);
  const [journeyDraft, setJourneyDraft] = React.useState<(JourneyObservationSession & { epoch: number; routeMode?: JourneyMode }) | null>(null);
  const journeyEpoch = React.useRef(0);
  const closeJourneyDraft = (epoch: number) => {
    if (journeyEpoch.current !== epoch) return;
    journeyEpoch.current++;
    setJourneyDraft(null);
  };
  const visualEpoch = React.useRef(0);
  const visualBaseline = React.useRef<CaryMemorySnapshot | null>(null);
  const visualRetry = React.useRef<{ epoch: number; generation: string; raw: VisualJournalRaw; delta: string; remaining: VisualCheckInDelta } | "unknown" | null>(null);
  const openVisualCheckIn = (session: VisualSession) => {
    visualRetry.current = null;
    const epoch = ++visualEpoch.current;
    visualBaseline.current = { moments, checkIns };
    setVisualCheckIn({ ...session, epoch, ...(accountJourney?{routeMode:journeyModeRef.current}:{}) });
  };
  const pendingNavigationFocus = React.useRef<"today-visual-discoveries" | "guest-sleep-energy-heading" | "timeline-heading" | "rhythm-main" | "guest-today-review" | "account-today-report" | "account-profile-heading" | "account-profile-entry" | "account-history-heading" | "account-journey-focus-action" | null>(null);
  React.useLayoutEffect(() => {
    const target = pendingNavigationFocus.current;
    if (!target) return;
    pendingNavigationFocus.current = null;
    const heading = target === "account-profile-entry" ? Array.from(document.querySelectorAll<HTMLElement>('[data-account-profile-entry]')).find(el=>el.getClientRects().length>0) : target === "rhythm-main" ? document.getElementById(target) : document.querySelector<HTMLElement>(`[data-testid="${target}"]`);
    if (target === "guest-today-review" || target === "account-today-report" || target === "account-journey-focus-action") {
      const destination = heading ?? document.querySelector<HTMLElement>('[data-testid="'+(target==='guest-today-review'?'guest-today-heading':'account-today-heading')+'"]');
      const focus = () => {
        if (!destination?.isConnected) return;
        destination.focus({ preventScroll: true });
        destination.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
      };
      // The detail modal may still be removing inert after the only meal was
      // deleted; wait one frame rather than focusing an inaccessible control.
      if (destination?.closest('[inert]')) {
        const frame = requestAnimationFrame(focus);
        return () => cancelAnimationFrame(frame);
      }
      focus();
      return;
    }
    if ((target === "timeline-heading" || target === "rhythm-main" || target === "account-profile-heading" || target === "account-history-heading") && heading) {
      heading.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    } else {
      heading?.focus();
    }
  }, [activeTab]);
  const [isCheckInModalOpen, setIsCheckInModalOpen] = React.useState(false);
  const [requestedPhase, setRequestedPhase] =
    React.useState<TimeOfDayPhase | null>(null);
  const [requestedCheckInDate, setRequestedCheckInDate] = React.useState<
    string | null
  >(null);
  const [editingCheckIn, setEditingCheckIn] =
    React.useState<DailyCheckIn | null>(null);
  const checkInBaseline=React.useRef<DailyCheckIn[] | null>(null);
  const partialCheckInRetry=React.useRef<{epoch:number,before:CaryMemorySnapshot,attempted:CaryMemorySnapshot}|null>(null);
  const [initialMealCategory, setInitialMealCategory] = React.useState<
    import("./types").MomentCategory | null
  >(null);
  const [initialMealText, setInitialMealText] = React.useState("");
  const [initialMealItems, setInitialMealItems] = React.useState<string[]>([]);
  const [initialMealNotes, setInitialMealNotes] = React.useState("");
  const [initialVoiceTranscript, setInitialVoiceTranscript] =
    React.useState("");
  const [mealClarificationQuestion, setMealClarificationQuestion] =
    React.useState("");
  const [isRegionalPortionQuestion, setIsRegionalPortionQuestion] = React.useState(false);
  const [voiceUnderstandingFailed, setVoiceUnderstandingFailed] =
    React.useState(false);
  const [addModalHasBack, setAddModalHasBack] = React.useState(false);
  const [isMiddayCatchUpOpen, setIsMiddayCatchUpOpen] = React.useState(false);
  const [editingMoment, setEditingMoment] = React.useState<FoodMoment | null>(
    null,
  );
  const [selectedMomentDetail, setSelectedMomentDetail] =
    React.useState<FoodMoment | null>(null);
  const detailBaseline = React.useRef<FoodMoment | null>(null);
  type HistoryOrigin={routeEpoch:number;id:string;date:string};
  const historyDetailOrigin=React.useRef<HistoryOrigin|null>(null);
  const historyEditOrigin=React.useRef<HistoryOrigin|null>(null);
  const historySessionCurrent=(session:HistoryOrigin)=>historyRouteActive.current&&historyRouteEpoch.current===session.routeEpoch&&accountHistoryAllowed(scope,historyReadable.current);
  const historyDetailRender=historyDetailOrigin.current,historyEditRender=historyEditOrigin.current;
  const historyRowCurrent=(session:HistoryOrigin,baseline:FoodMoment|null)=>{
    if(!historySessionCurrent(session)||baseline?.id!==session.id||baseline.date!==session.date)return false;
    try{const durable=readJournal();return Boolean(historyMealForSelection(getGuestDayReviews(durable.moments,durable.checkIns,new Date(),'account'),session.date,baseline))}
    catch{return false}
  };
  const historyDetailGuard=()=>!historyDetailRender||(historyDetailOrigin.current===historyDetailRender&&historyRowCurrent(historyDetailRender,detailBaseline.current));
  const historyEditGuard=()=>!historyEditRender||(historyEditOrigin.current===historyEditRender&&historyRowCurrent(historyEditRender,editingMoment));
  const selectMomentDetail = (moment: FoodMoment) => {
    historyDetailOrigin.current=null;
    detailBaseline.current = moments.find(row => row.id === moment.id) ?? null;
    setSelectedMomentDetail(moment);
  };
  // Called only synchronously from the fresh scoped History read while its
  // date/meal preimage still matches. Keep the durable raw row for editing.
  const selectHistoryMeal=(moment:FoodMoment)=>{
    if(!historyRouteActive.current||!accountHistoryAllowed(scope,historyReadable.current))return false;
    historyDetailOrigin.current={routeEpoch:historyRouteEpoch.current,id:moment.id,date:moment.date};
    detailBaseline.current=moment;
    setSelectedMomentDetail(moment.mealSelection?{...momentMetadataForView(moment),title:visualMealTitle(moment,language),imageUrl:visualMealImage(moment)}:momentMetadataForView(localizeCheckInMoment(moment,language)));
    return true;
  };
  const mealStartedAt = React.useRef<number | null>(null);
  const mealSaveEpoch = React.useRef(0);
  const accountMealDraft = React.useRef<{ epoch:number; date:string; mode:JourneyMode; phase?:TimeOfDayPhase } | null>(null);
  React.useEffect(()=>{
    if(journalReadable&&personalScopeCurrent(scope))return;
    if(historyDetailOrigin.current){historyDetailOrigin.current=null;detailBaseline.current=null;setSelectedMomentDetail(null);}
    if(historyEditOrigin.current){historyEditOrigin.current=null;++mealSaveEpoch.current;setIsVisualMealOpen(false);setIsAddModalOpen(false);setEditingMoment(null);}
  },[journalReadable,scope]);
  // Closing or unmounting a pending editor invalidates its queued save even
  // if the account gate changes before the journal lock becomes available.
  const mealEditorMounted = React.useRef(false);
  React.useEffect(() => {
    mealEditorMounted.current = true;
    return () => { mealEditorMounted.current = false; };
  }, []);
  const checkInSaveEpoch = React.useRef(0);
  const checkinStartedAt = React.useRef<number | null>(null);
  // Full Voice AI work may outlive its recorder; newer interaction wins.
  const voiceSubmissionSession = React.useRef(createVoiceSubmissionSession());
  const invalidateVoiceSubmission = () => {
    if(accountJourney){++accountFocusEpoch.current;refreshAccountFocus();}
    voiceSubmissionSession.current.invalidate();
  };

  React.useEffect(() => {
    if (mealFirst) return;
    trackUx({
      eventName: "app_opened",
      surface: "app",
      language,
      metadata: { route: "today" },
    });
  }, []);
  const completedToday = React.useMemo(() => {
    const today = accountRenderDate;
    return new Set(
      checkIns
        .filter((c) => c.date === today && regularCheckIn(c))
        .map((c) => c.timeOfDay),
    );
  }, [checkIns, accountRenderDate]);

  const beginCheckIn = React.useCallback(
    (
      source = "unknown",
      phase: TimeOfDayPhase | null = null,
      targetDate: string | null = null,
    ) => {
      invalidateVoiceSubmission();
      checkinStartedAt.current = Date.now();
      checkInSaveEpoch.current++;partialCheckInRetry.current=null;
      checkInBaseline.current=checkIns;
      setRequestedPhase(phase);
      setRequestedCheckInDate(targetDate);
      const date = targetDate || getLocalDateKey();
      setEditingCheckIn(
        phase
          ? (checkIns.find(
              (c) =>
                c.date === date &&
                c.timeOfDay === phase &&
                regularCheckIn(c),
            ) ?? null)
          : null,
      );
      trackUx({
        eventName: "flow_started",
        surface: "checkin",
        language,
        metadata: { source, targetDate: targetDate || undefined },
      });
      if (
        !phase &&
        new Date().getHours() >= 16 &&
        !completedToday.has("midday")
      ) {
        trackUx({
          eventName: "catchup_shown",
          surface: "checkin",
          language,
          metadata: { phase: "midday" },
        });
        setIsMiddayCatchUpOpen(true);
        return;
      }
      setIsCheckInModalOpen(true);
    },
    [checkIns, completedToday, language],
  );
  const openFoodCapture = React.useCallback(
    (
      category: import("./types").MomentCategory | null = null,
      fromCapture = false,
      initialText = "",
      initialItems: string[] = [],
      initialNotes = "",
      voiceTranscript = "",
      understandingFailed = false,
      clarificationQuestion = "",
      regionalPortionQuestion = false,
    ) => {
      invalidateVoiceSubmission();
      mealStartedAt.current = Date.now();
      setInitialMealCategory(category);
      setInitialMealText(initialText);
      setInitialMealItems(initialItems);
      setInitialMealNotes(initialNotes);
      setInitialVoiceTranscript(voiceTranscript);
      setMealClarificationQuestion(clarificationQuestion);
      setIsRegionalPortionQuestion(regionalPortionQuestion);
      setVoiceUnderstandingFailed(understandingFailed);
      setAddModalHasBack(fromCapture);
      trackUx({
        eventName: "flow_started",
        surface: "meal_editor",
        language,
        metadata: { source: fromCapture ? "capture_choice" : "direct" },
      });
      setEditingMoment(null);
      setIsAddModalOpen(true);
    },
    [language],
  );
  const openCapture = React.useCallback(() => {
    invalidateVoiceSubmission();
    if (mealFirst) {
      setEditingMoment(null);
      setInitialMealCategory(null);
      setIsVisualMealOpen(true);
      return;
    }
    trackUx({
      eventName: "capture_opened",
      surface: "capture_choice",
      language,
    });
    setIsCaptureOpen(true);
  }, [language, mealFirst]);
  const openVoiceJournal = React.useCallback(
    (source = "today_voice") => {
      invalidateVoiceSubmission();
      trackUx({
        eventName: "flow_started",
        surface: "voice_journal",
        language,
        metadata: { source },
      });
      setIsCaptureOpen(false);
      setIsProfileOnboardingVoice(false);
      setIsVoiceCaptureOpen(true);
    },
    [language],
  );

  const handleSaveMoment = async (
    momentData: Omit<FoodMoment, "id" | "createdAt">,
    canSave: () => boolean = () => true,
  ) => {
    const saveEpoch = mealSaveEpoch.current;
    const candidate: FoodMoment = {
      ...momentData,
      id: editingMoment?.id ?? createEntityId("moment", Date.now()),
      createdAt: editingMoment?.createdAt ?? Date.now(),
    };
    const editedMoment = editingMoment ? preserveMalformedMomentNote(preserveMomentTags(candidate, editingMoment), editingMoment) : candidate;
    const persistence = await mutateJournal(durable => {
      if (editingMoment) {
        assertMomentIdentityWritable(durable.moments, editingMoment.id);
        requireCurrent(durable.moments, editingMoment);
      }
      return {
        moments: editingMoment ? durable.moments.map(row => row.id === editingMoment.id ? editedMoment : row)
          : [editedMoment, ...durable.moments],
        checkIns: editingMoment
          ? reconcileCheckInFromMomentEdit(durable.checkIns, editingMoment, editedMoment)
          : durable.checkIns,
      };
    }, () => mealSaveEpoch.current === saveEpoch && canSave());
    if (persistence !== true) {
      // A rejected save belonging to a closed editor must not paint an error
      // over a newer draft. An active editor still owns its inline error.
      if (scope?.mode !== "account" || (mealSaveEpoch.current === saveEpoch && canSave())) setMomentPersistenceError(persistence);
      return persistence;
    }
    setMomentPersistenceError(null);
    if (!mealFirst && mealStartedAt.current) {
      trackUx({
        eventName: "flow_finished",
        surface: "meal_editor",
        language,
        durationMs: Date.now() - mealStartedAt.current,
        outcome: "completed",
        metadata: {
          category: momentData.category,
          has_photo: Boolean(momentData.imageUrl),
        },
      });
      mealStartedAt.current = null;
    }
    if (editingMoment) setEditingMoment(null);
    return true as const;
  };

  const handleSaveCheckIn = async (
    checkInData: Omit<DailyCheckIn, "id" | "createdAt">,
  ) => {
    const saveEpoch = checkInSaveEpoch.current;
    const now = Date.now();
    const partial = partialCheckInRetry.current?.epoch===saveEpoch ? partialCheckInRetry.current : null;
    const partialRow=partial?.attempted.checkIns.find(c=>c.date===checkInData.date&&c.timeOfDay===checkInData.timeOfDay&&regularCheckIn(c));
    const newCheckIn: DailyCheckIn = {
      ...editingCheckIn,
      ...checkInData,
      id: partialRow?.id ?? editingCheckIn?.id ?? createEntityId("user-checkin", now),
      createdAt: partialRow?.createdAt ?? editingCheckIn?.createdAt ?? now,
    };
    const previousCheckIns = (checkInBaseline.current ?? checkIns).filter(
      (c) =>
        c.date === checkInData.date &&
        c.timeOfDay === checkInData.timeOfDay &&
        regularCheckIn(c),
    );
    const persistence = await mutateJournal(durable => {
    const currentPhase = durable.checkIns.filter(c => c.date === checkInData.date && c.timeOfDay === checkInData.timeOfDay && regularCheckIn(c));
    // A verified partial result belongs only to this still-open save epoch.
    // Retry it without accepting any intervening changes from another tab.
    const expectedPartial=partial?.attempted.checkIns.filter(c=>c.date===checkInData.date&&c.timeOfDay===checkInData.timeOfDay&&regularCheckIn(c));
    const retryOwnPartial=Boolean(partial&&expectedPartial&&JSON.stringify(currentPhase)===JSON.stringify(expectedPartial)&&
      JSON.stringify(durable.moments)===JSON.stringify(partial.before.moments));
    if (!retryOwnPartial && JSON.stringify(currentPhase) !== JSON.stringify(previousCheckIns)) throw new JournalConflict();
    if (editingCheckIn&&!retryOwnPartial) requireCurrent(durable.checkIns, editingCheckIn);
    const nextCheckIns = [
      newCheckIn,
      ...durable.checkIns.filter(
        (c) =>
          !(
            c.date === checkInData.date &&
            c.timeOfDay === checkInData.timeOfDay &&
            regularCheckIn(c)
          ),
      ),
    ];
    let nextMoments: FoodMoment[] | undefined;
    if (checkInData.food?.mealTitle) {
      const category = checkInData.food.category;
      const matchedPhoto = getDishPhoto(checkInData.food.mealTitle, category);
      const copy = getCheckInMomentCopy(language, category);
      const newMoment: FoodMoment = {
        id: createEntityId("moment", now),
        title: checkInData.food.mealTitle,
        label: copy.label,
        category,
        date: checkInData.date,
        time: checkInData.time,
        location: copy.location,
        locationCategory: "home",
        imageUrl: matchedPhoto?.url || "",
        mood: checkInData.wellbeing.mood,
        hungerLevel: checkInData.food.hungerBefore,
        fullnessLevel: checkInData.food.fullnessAfter,
        eatingPace: checkInData.food.eatingPace,
        distraction: checkInData.food.distraction,
        coachFeedback: {
          title: copy.captured,
          message: checkInData.coachSummary || copy.fallbackSummary,
          type: "praise",
          badge: copy.badge,
        },
        notes: checkInData.wellbeing.note,
        tags: [
          copy.badge,
          checkInData.timeOfDay,
          `${CHECKIN_SOURCE_TAG}${newCheckIn.id}`,
        ],
        createdAt: now,
      };
      nextMoments = reconcileCheckInMoments(
        durable.moments, previousCheckIns, checkInData.date, checkInData.timeOfDay, newMoment,
      );
    } else if (previousCheckIns.length) {
      const reconciled = reconcileCheckInMoments(
        durable.moments, previousCheckIns, checkInData.date, checkInData.timeOfDay,
      );
      if (reconciled.length !== durable.moments.length) nextMoments = reconciled;
    }
    return { moments: nextMoments ?? durable.moments, checkIns: nextCheckIns };
    }, () => checkInSaveEpoch.current === saveEpoch, undefined, (before,attempted)=>{
      const observed=readJournal();
      if(checkInSaveEpoch.current===saveEpoch&&JSON.stringify(observed.checkIns)===JSON.stringify(attempted.checkIns)&&JSON.stringify(observed.moments)===JSON.stringify(before.moments))
        partialCheckInRetry.current={epoch:saveEpoch,before,attempted};
    }, Boolean(partial));
    if (persistence !== true) return persistence;
    if(checkInSaveEpoch.current!==saveEpoch)return "conflict";
    partialCheckInRetry.current=null;
    if (checkinStartedAt.current) {
      trackUx({
        eventName: "flow_finished",
        surface: "checkin",
        language,
        durationMs: Date.now() - checkinStartedAt.current,
        outcome: "completed",
        metadata: { phase: checkInData.timeOfDay, has_photo: false },
      });
      checkinStartedAt.current = null;
    }
    setEditingCheckIn(null);
    return true as const;
  };

  const applyVoiceJournal = async (
      result: Awaited<ReturnType<typeof processVoiceCheckIn>>,
      transcript: string,
      submissionId: number,
    ) => {
      const journal = buildVoiceJournalEntries(result, transcript, language);
      if (journal.moments.length || journal.checkIns.length) {
        const persistence = await mutateJournal(durable => ({
          moments: mergeVoiceMoments(durable.moments, journal.moments),
          checkIns: mergeVoiceCheckIns(durable.checkIns, journal.checkIns, SEEDED_CHECKIN_IDS),
        }), () => voiceSubmissionSession.current.isCurrent(submissionId));
        if (persistence !== true) {
          if (voiceSubmissionSession.current.isCurrent(submissionId)) setMomentPersistenceError(persistence);
          return true;
        }
        trackUx({
          eventName: "flow_finished",
          surface: "voice_journal",
          language,
          outcome: "completed",
          metadata: {
            meals: journal.moments.length,
            checkins: journal.checkIns.length,
          },
        });
        return true;
      }
      return false;
    };

  const cancelMeal = () => {
    historyEditOrigin.current=null;
    mealSaveEpoch.current++;
    invalidateVoiceSubmission();
    setInitialMealCategory(null);
    setInitialMealText("");
    setInitialMealItems([]);
    setInitialMealNotes("");
    setInitialVoiceTranscript("");
    setMealClarificationQuestion("");
    setIsRegionalPortionQuestion(false);
    setVoiceUnderstandingFailed(false);
    setAddModalHasBack(false);
    if (mealStartedAt.current) {
      trackUx({
        eventName: "flow_finished",
        surface: "meal_editor",
        language,
        durationMs: Date.now() - mealStartedAt.current,
        outcome: "cancelled",
      });
      mealStartedAt.current = null;
    }
    setIsAddModalOpen(false);
    setEditingMoment(null);
  };
  const backFromMeal = () => {
    mealSaveEpoch.current++;
    invalidateVoiceSubmission();
    setIsAddModalOpen(false);
    setInitialMealText("");
    setInitialMealItems([]);
    setInitialMealNotes("");
    setInitialVoiceTranscript("");
    setMealClarificationQuestion("");
    setIsRegionalPortionQuestion(false);
    setVoiceUnderstandingFailed(false);
    setInitialMealCategory(null);
    setAddModalHasBack(false);
    setIsCaptureOpen(true);
  };
  const cancelCheckin = () => {
    checkInSaveEpoch.current++;
    checkInBaseline.current=null;partialCheckInRetry.current=null;
    setRequestedPhase(null);
    setRequestedCheckInDate(null);
    setEditingCheckIn(null);
    if (checkinStartedAt.current) {
      trackUx({
        eventName: "flow_finished",
        surface: "checkin",
        language,
        durationMs: Date.now() - checkinStartedAt.current,
        outcome: "cancelled",
      });
      checkinStartedAt.current = null;
    }
    setIsCheckInModalOpen(false);
    setIsMiddayCatchUpOpen(false);
  };
  const handleDeleteMoment = async (id: string, guard:()=>boolean=()=>true) => {
    invalidateVoiceSubmission();
    const moment = detailBaseline.current?.id === id ? detailBaseline.current : moments.find(m => m.id === id);
    if (!moment) return false;
    const persistence = await mutateJournal(durable => {
      assertMomentIdentityWritable(durable.moments, id);
      const current = requireCurrent(durable.moments, moment);
      assertMomentSourceWritable(current, durable.checkIns);
      const sourceCheckInId = readMomentTags(current.tags).find(tag => tag.startsWith(CHECKIN_SOURCE_TAG))?.slice(CHECKIN_SOURCE_TAG.length);
      if(sourceCheckInId && durable.checkIns.some(row=>row.id===sourceCheckInId&&(isJourneyObservationRow(row)||isVisualCheckIn(row))))throw new JournalConflict();
      return {
        moments: durable.moments.filter(row => row.id !== id),
        checkIns: sourceCheckInId ? durable.checkIns.map(row => row.id === sourceCheckInId ? { ...row, food: undefined } : row) : durable.checkIns,
      };
    }, guard, () => {
      setSelectedMomentDetail(previous => previous?.id === id ? null : previous);
    });
    if (persistence !== true) { setMomentPersistenceError(persistence); return false; }
    setMomentPersistenceError(null);
    return true;
  };
  const handleToggleFavorite = async (id: string, guard:()=>boolean=()=>true) => {
    invalidateVoiceSubmission();
    const moment = detailBaseline.current?.id === id ? detailBaseline.current : moments.find(m => m.id === id);
    if (!moment) return false;
    const persistence = await mutateJournal(durable => {
      assertMomentIdentityWritable(durable.moments, id);
      requireCurrent(durable.moments, moment);
      return { ...durable, moments: durable.moments.map(row => row.id === id ? { ...row, isFavorite: !row.isFavorite } : row) };
    },guard);
    if (persistence !== true) { setMomentPersistenceError(persistence); return false; }
    setMomentPersistenceError(null);
    if (selectedMomentDetail?.id === id) { detailBaseline.current = { ...moment, isFavorite: !moment.isFavorite }; setSelectedMomentDetail(previous => previous ? { ...previous, isFavorite: !previous.isFavorite } : null); }
    return true;
  };
  const repeatPending=React.useRef(false);
  const handleRepeatMeal = async (moment: FoodMoment, guard:()=>boolean=()=>true, expected?:FoodMoment) => {
    if(repeatPending.current)return false;
    repeatPending.current=true;
    try{
    invalidateVoiceSubmission();
    const preimage=expected??moments.find(row=>row.id===moment.id);
    const persistence = await mutateJournal(durable => {
      assertMomentIdentityWritable(durable.moments, moment.id);
      const current = durable.moments.find(row => row.id === moment.id);
      if (!current || (accountJourney && !preimage)) throw new JournalConflict();
      if(accountJourney && preimage)requireCurrent(durable.moments,preimage);
      return { ...durable, moments: [repeatMeal(current), ...durable.moments] };
    },()=>guard()&&(!accountJourney||personalScopeCurrent(scope)));
    if (persistence !== true) { setMomentPersistenceError(persistence); return false; }
    setMomentPersistenceError(null);
    return true;
    }finally{repeatPending.current=false;}
  };
  const go = (tab: ActiveTab, reviewDate: string | null = null, fromGuestToday = false) => {
    setInitialJournalReviewDate(!mealFirst && tab === "timeline" ? reviewDate : null);
    invalidateVoiceSubmission();
    if(accountJourney&&!(tab==="timeline"&&fromGuestToday))accountFocusReportOrigin.current=false;
    if(tab==="calendar"){
      if(!accountPhotoAccess()||mealFirst||activeTab==="calendar")return;
      ++historyRouteEpoch.current;historyRouteActive.current=true;setInitialHistoryDate(reviewDate);
      pendingNavigationFocus.current="account-history-heading";
    }else if(historyRouteActive.current){
      historyRouteActive.current=false;++historyRouteEpoch.current;setInitialHistoryDate(null);
      if(historyDetailOrigin.current){historyDetailOrigin.current=null;detailBaseline.current=null;setSelectedMomentDetail(null);}
      if(historyEditOrigin.current){historyEditOrigin.current=null;mealSaveEpoch.current++;setIsVisualMealOpen(false);setIsAddModalOpen(false);setEditingMoment(null);}
    }
    if(tab==="profile"){
      if(!accountPhotoAccess()||mealFirst||activeTab==="profile")return;
      profileReturnTab.current=activeTab;
      profileRouteActive.current=true;
      pendingNavigationFocus.current="account-profile-heading";
    }else{
      profileRouteActive.current=false;
      if(activeTab==="profile"&&tab===profileReturnTab.current)pendingNavigationFocus.current="account-profile-entry";
    }
    if(accountJourney){
      if(tab==="type_analysis"&&!insightsRouteActive.current){++insightsRouteEpoch.current;insightsRouteActive.current=true;}
      else if(tab!=="type_analysis"&&insightsRouteActive.current){insightsRouteActive.current=false;++insightsRouteEpoch.current;}
    }
    setInitialGuestReviewDate(mealFirst && tab === "timeline" ? reviewDate : null);
    setGuestReviewFromToday(mealFirst && tab === "timeline" && reviewDate !== null && fromGuestToday);
    // Account day reports are a deliberate, distinct route. The existing
    // account meal-only journal/date shortcut and guest routes stay intact.
    if(accountJourney && tab==="timeline" && reviewDate!==null && fromGuestToday){
      setInitialJournalReviewDate(null);setInitialGuestReviewDate(reviewDate);setGuestReviewFromToday(true);
    }
    setCoachDraft("");
    if (accountJourney && tab!==activeTab) {
      journeyEpoch.current++;setJourneyDraft(null);
      visualEpoch.current++;visualBaseline.current=null;visualRetry.current=null;setVisualCheckIn(null);
      if(accountMealDraft.current){mealSaveEpoch.current++;accountMealDraft.current=null;setIsVisualMealOpen(false);setEditingMoment(null);}
    }
    if (mealFirst) {
      if (tab === "type_analysis" && activeTab !== "type_analysis") pendingNavigationFocus.current = "guest-sleep-energy-heading";
      if (tab === "today" && activeTab === "type_analysis") pendingNavigationFocus.current = "today-visual-discoveries";
      setActiveTab(tab === "timeline" || tab === "type_analysis" ? tab : "today");
      return;
    }
    setActiveTab(tab === "type_analysis" || tab === "timeline" || tab === "coach" || tab === "profile" || tab === "calendar" ? tab : "today");
  };
  const goFromGuestNavigation = (tab: ActiveTab) => {
    // Re-selecting the active tab preserves an open day review. The in-page
    // Back action still returns to the selected-date picker or Today shortcut.
    if (!mealFirst || tab === activeTab || !["today", "timeline", "type_analysis"].includes(tab)) return;
    go(tab);
    if (tab === "today") pendingNavigationFocus.current = "rhythm-main";
    if (tab === "timeline") pendingNavigationFocus.current = "timeline-heading";
  };
  const askCoachFromDiscovery = (observation: string) => {
    if(accountJourney&&!accountPhotoAccess())return;
    invalidateVoiceSubmission();
    const draft = buildDiscoveryCoachDraft(observation, language);
    if (!draft) return;
    setCoachDraft(draft);
    setInitialJournalReviewDate(null);
    if(insightsRouteActive.current){insightsRouteActive.current=false;++insightsRouteEpoch.current;}
    setActiveTab("coach");
  };

  // The account shortcut is an additive entry point, not guest mode or a
  // new save mechanism. Recheck actual authority at every click.
  const accountPhotoAccess = () => scope?.mode === "account" && journalReady && journalReadable && personalScopeCurrent(scope);
  const goFromAccountMobileNavigation = (tab: ActiveTab) => {
    if (!accountPhotoAccess() || tab === activeTab) return;
    go(tab);
    // A direct dock selection focuses the destination, unlike the in-page
    // Profile Back action, which deliberately restores its profile opener.
    if (tab === "timeline") pendingNavigationFocus.current = "timeline-heading";
    else if (tab === "today" || tab === "type_analysis" || tab === "coach") pendingNavigationFocus.current = "rhythm-main";
  };
  const reviewToday = (date: string) => {
    // Recheck at click time; a stale Today action must not review yesterday.
    if (date === getLocalDateKey() && countInsightsObservedDays(moments.filter(m => m.date === date)) > 0) {
      go("timeline", date);
    } else {
      pendingNavigationFocus.current = "timeline-heading";
      go("timeline");
    }
  };
  const accountRenderMode = journeyMode;
  const journeyAccess = () => journalReady && activeTab === "today" && (accountJourney ? accountPhotoAccess() : scope?.mode === "guest" && mealFirst);
  const accountJourneyCurrent = () => accountPhotoAccess() && activeTab === "today" && journeyModeRef.current===accountRenderMode && getLocalDateKey()===accountRenderDate;
  const openAccountPhase = (phase: TimeOfDayPhase, previousDate?: string) => {
    if (!accountJourneyCurrent() || isVisualMealOpen || visualCheckIn || journeyDraft) return;
    const now = new Date();
    if (previousDate) {
      if (phase !== "evening" || getLateNightEveningTarget(now, checkIns.filter(regularCheckIn)) !== previousDate) return;
      beginCheckIn("late_night_previous_day", phase, previousDate);
    } else {
      if (!isPhaseAvailable(phase, now.getHours())) return;
      const targetDate = completedToday.has(phase) ? accountRenderDate : null;
      beginCheckIn("today_phase_card", phase === "evening" && !targetDate && !completedToday.has("midday") ? null : phase, targetDate);
    }
  };
  const openAccountPhoto = (category?: import("./types").MomentCategory) => {
    if (!accountPhotoAccess() || activeTab !== "today" || mealFirst || !accountJourneyCurrent() || isVisualMealOpen || visualCheckIn || journeyDraft) return false;
    invalidateVoiceSubmission();
    mealSaveEpoch.current++;
    accountMealDraft.current={epoch:mealSaveEpoch.current,date:accountRenderDate,mode:accountRenderMode,...(category?{phase:getCurrentPhase(new Date().getHours())}:{})};
    mealStartedAt.current = null;
    setEditingMoment(null);
    setInitialMealCategory(category??null);
    setIsVisualMealOpen(true);
    return true;
  };
  const openJourneyCheckIn=(target:JourneyCheckInTarget,rendered:VisualCheckInSession)=>{
          const now = new Date();
          const session = getVisualCheckInSession(now);
          if ((accountJourney && (!journeyAccess() || !accountJourneyCurrent())) || session.date !== rendered.date || session.sleepAvailable !== rendered.sleepAvailable ||
              session.energyPhase !== rendered.energyPhase || !canSelectJourneyStep(target, session)) return false;
          if(accountJourney)invalidateVoiceSubmission();
          openVisualCheckIn({ ...session, journeyTarget: target, initialConflict:accountJourney&&visualSlot(checkIns,session.date,target==="sleep"?"morning":target,journeyNamespace).ambiguous, ...(target !== "sleep" ? { energyOnlyAt: now } : {}) });
          return true;
  };
  const openJourneyObservation=(moment:JourneyObservationMoment,rendered:VisualCheckInSession)=>{
          const now = new Date(), actual = getVisualCheckInSession(now);
          if (!journeyAccess() || (accountJourney && !accountJourneyCurrent()) || actual.date !== rendered.date ||
            actual.sleepAvailable !== rendered.sleepAvailable || actual.energyPhase !== rendered.energyPhase || !journeyMomentAvailable(moment, now)) return false;
          const baseline = readJourneyObservation(checkIns, actual.date, moment, now, journeyNamespace);
          if(accountJourney)invalidateVoiceSubmission();
          // An ambiguous stored row is not a blank answer. Opening it does not overwrite it; the save preflight rejects the conflict.
          setJourneyDraft({ date: actual.date, moment, phase: getCurrentPhase(now.getHours()), baseline: baseline.row, ambiguous:accountJourney&&baseline.ambiguous, namespace:journeyNamespace, routeMode:accountJourney?journeyModeRef.current:undefined, epoch: ++journeyEpoch.current });
          return true;
  };

  // Primary focus is a read-only, scope-locked decision boundary. Existing
  // explicit editors and report navigation are the only resulting actions.
  const focusRenderEpoch=accountFocusEpoch.current;
  const focusRoute=React.useRef({activeTab,busy:false});
  focusRoute.current={activeTab,busy:Boolean(isVisualMealOpen||isAddModalOpen||visualCheckIn||journeyDraft||isCaptureOpen||isVoiceCaptureOpen||isProfileIntroOpen||isCheckInModalOpen||isMiddayCatchUpOpen||selectedMomentDetail)};
  const activateAccountFocus=async(expected:AccountJourneyFocus):Promise<boolean>=>{
    const request=++accountFocusRequest.current;
    const guard=()=>mealEditorMounted.current&&historyReadable.current&&personalScopeCurrent(scope)&&scope?.mode==="account"&&
      focusRoute.current.activeTab==="today"&&!focusRoute.current.busy&&accountFocusEpoch.current===focusRenderEpoch&&
      accountFocusRequest.current===request&&journeyModeRef.current===accountRenderMode;
    if(!accountPhotoAccess()||!guard())return false;
    try{
      return await withPersonalContext(scope,guard,()=>{
        const before=readVisualJournalRaw(localStorage),durable=readJournal();
        if(!guard())return false;
        if(!equalVisualJournalRaw(before,readVisualJournalRaw(localStorage))){window.dispatchEvent(new Event("rhythm-journal-updated"));refreshAccountFocus();return false;}
        const now=new Date(),fresh=currentAccountJourneyFocus(durable.moments,durable.checkIns,now,accountRenderMode);
        // Keep the existing editor baselines truthful. Never silently launch
        // another step or report after a durable revision, clock or route change.
        if(!sameAccountJourneyFocus(expected,fresh.focus)||JSON.stringify(durable.moments)!==JSON.stringify(moments)||JSON.stringify(durable.checkIns)!==JSON.stringify(checkIns)){
          updateJournal(durable);refreshAccountFocus();return false;
        }
        if(!guard()||getLocalDateKey(now)!==accountRenderDate)return false;
        const action=fresh.focus.action;
        if(action.kind==="step"){
          const selection=getJourneySelection(action.id,fresh.journey,new Date(),accountRenderMode);
          if(selection==="refresh"||selection==="unavailable")return false;
          if(isJourneyObservationMoment(action.id))return openJourneyObservation(action.id,fresh.journey.session);
          if(isJourneyCheckInTarget(action.id))return openJourneyCheckIn(action.id,fresh.journey.session);
          return openAccountPhoto(action.id);
        }else if(action.kind==="report"){
          if(getLocalDateKey()!==action.date){refreshAccountFocus();return false;}
          accountFocusReportOrigin.current=true;go("timeline",action.date,true);
        }else{
          pendingNavigationFocus.current="timeline-heading";go("timeline");
        }
        return true;
      });
    }catch{
      if(guard()){setJournalReadable(false);setMomentPersistenceError("conflict");refreshAccountFocus();}
      return false;
    }
  };
  const visualAccountSaveEpoch = mealSaveEpoch.current;

  const accountInsightsOverview=scope?.mode==="account"&&personalScopeCurrent(scope)?<AccountInsightsOverview key={insightsRenderEpoch} scope={scope} journalReadable={journalReadable} moments={moments} checkIns={checkIns}
    minute={Math.floor(accountRenderNow.getTime()/60000)} isCurrentRoute={insightsRouteCurrent} onOpenDate={date=>{if(insightsRouteCurrent()&&accountHistoryAllowed(scope,historyReadable.current))go("calendar",date);}}/>:null;
  const content =
    activeTab === "calendar" ? (
      scope?.mode==="account"&&personalScopeCurrent(scope)?<AccountHistoryView key={historyRouteRenderEpoch} scope={scope} initialDate={initialHistoryDate} journalReadable={journalReadable} moments={moments} checkIns={checkIns}
        minute={Math.floor(accountRenderNow.getTime()/60000)} isCurrentRoute={historyRouteCurrent} detailOpen={Boolean(selectedMomentDetail)}
        editorOpen={isVisualMealOpen||isAddModalOpen} onSelectMeal={selectHistoryMeal}/>:null
    ) : activeTab === "profile" ? (
      scope?.mode==="account"&&accountPhotoAccess()?<AccountProfileReviewView scope={scope} isCurrentRoute={profileRouteCurrent}
        onBack={()=>go(profileReturnTab.current)}
        onStartIntro={()=>go("today")}
        onProfileChanged={()=>{void loadIntroProfile(scope).then(profile=>{if(personalScopeCurrent(scope)){setIntroProfile(profile);setIntroStorageError(false)}}).catch(()=>{if(personalScopeCurrent(scope)){setIntroProfile(null);setIntroStorageError(true)}})}}/>:null
    ) : activeTab === "type_analysis" && mealFirst ? (
      <VisualSleepEnergyDiscoveries moments={moments} checkIns={checkIns} onBack={() => go("today")}
        onReviewDay={(date) => go("timeline", date)}
        onEnergy={() => {
          const now = new Date();
          if (getGuestSleepEnergy(checkIns, now).energyAction === "available")
            openVisualCheckIn({ ...getVisualCheckInSession(now), energyOnlyAt: now });
        }}
      />
    ) : activeTab === "type_analysis" ? (
      accountJourney&&!accountPhotoAccess()?accountInsightsOverview:<NutritionTypeAnalysisView namespace={journeyNamespace} accountOverview={accountJourney?accountInsightsOverview:undefined}
        moments={localizedMoments}
        recordedMoments={moments}
        checkIns={checkIns}
        onOpenCheckIn={openCapture}
        onOpenAddMoment={openCapture}
        onAskCoach={askCoachFromDiscovery}
      />
    ) : activeTab === "timeline" ? (
      <FoodCalendarView
        moments={localizedMoments}
        recordedMoments={moments}
        checkIns={checkIns}
        onSelectMoment={selectMomentDetail}
        onOpenAddModal={openCapture}
        selectionOnly={mealFirst}
        accountDayReports={accountJourney}
        initialReviewDate={initialJournalReviewDate}
        initialGuestReviewDate={initialGuestReviewDate}
        onReturnToToday={photoJourney && guestReviewFromToday ? () => {
          pendingNavigationFocus.current = accountJourney ? (accountFocusReportOrigin.current?"account-journey-focus-action":"account-today-report") : "guest-today-review";
          go("today");
        } : undefined}
      />
    ) : activeTab === "coach" ? (
      <FoodCoachView
        scope={scope}
        moments={localizedMoments}
        checkIns={accountJourney ? checkIns.filter(regularCheckIn) : checkIns}
        onOpenAddModal={openCapture}
        onOpenCheckInModal={() => beginCheckIn("coach")}
        onSelectMoment={selectMomentDetail}
        onNavigateToTimeline={() => go("timeline")}
        onNavigateToTypeAnalysis={() => go("type_analysis")}
        prefillQuestion={coachDraft}
      />
    ) : photoJourney ? (
      <VisualMealToday accountNow={accountJourney ? accountRenderNow : undefined} namespace={journeyNamespace} moments={accountJourney&&!accountPhotoAccess()?[]:localizedMoments} recordedMoments={accountJourney&&!accountPhotoAccess()?[]:moments} checkIns={accountJourney&&!accountPhotoAccess()?[]:checkIns} journeyMode={journeyMode}
        isCurrentJourneyMode={mode => journeyModeRef.current === mode && (!accountJourney || journeyAccess())}
        onJourneyMode={(mode, renderedMode) => {
          if (journeyModeRef.current !== renderedMode || !journeyAccess() || (accountJourney && !accountJourneyCurrent()) || visualCheckIn || journeyDraft || isVisualMealOpen) return;
          if(accountJourney&&mode!==renderedMode)++accountFocusEpoch.current;
          journeyModeRef.current = mode;
          setJourneyMode(mode);
        }}
        accountControls={accountJourney && accountPhotoAccess() ? (()=>{
          const ar=language==="ar", fullDay=shouldUseFullDayVoiceRecap(accountRenderNow.getHours(),completedToday), prompt=voiceHomePrompt(language,fullDay);
          const hasMeal=countInsightsObservedDays(moments.filter(m=>m.date===accountRenderDate))>0;
          return <div className="mt-3 space-y-3">
            <button type="button" data-testid="voice-home-mic" data-full-day-recap={String(fullDay)} onClick={()=>{if(accountJourneyCurrent())openVoiceJournal("today_home");}} className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-[#E5DAC6] bg-white px-3 py-2 text-start text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]"><Mic2 aria-hidden="true" className="h-5 w-5 shrink-0 text-[#45613E]"/><span>{prompt.title}</span></button>
            <div data-testid="account-today-photo-actions" className="grid min-w-0 grid-cols-2 gap-2">
              <button type="button" data-testid="today-account-photo" onClick={()=>openAccountPhoto()} className="flex min-h-14 min-w-0 items-center gap-2 rounded-xl bg-[#293D34] px-3 py-2 text-start text-sm font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]"><Camera aria-hidden="true" className="h-5 w-5 shrink-0"/><span className="min-w-0 [overflow-wrap:anywhere]">{ar?"سجّل وجبة بالصورة":"Log a meal with a photo"}</span></button>
              <button type="button" data-testid="today-account-journal" onClick={()=>{if(accountPhotoAccess())reviewToday(accountRenderDate);}} className="flex min-h-14 min-w-0 items-center gap-2 rounded-xl border border-[#D7E0D1] bg-[#F5F8F2] px-3 py-2 text-start text-sm font-bold text-[#3F5739] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]"><CalendarDays aria-hidden="true" className="h-5 w-5 shrink-0"/><span className="min-w-0 [overflow-wrap:anywhere]">{hasMeal?(ar?"وجبات اليوم":"Today’s meals"):(ar?"اليوميات":"Journal")}</span></button>
            </div>
          </div>;
        })() : undefined}
        accountPlan={accountJourney ? <PersonalPlanHomeCard namespace="account" scope={scope} profile={personalScopeCurrent(scope)?introProfile:null} moments={moments} checkIns={accountPhotoAccess()?checkIns:[]} completedPhases={completedToday} hour={accountRenderNow.getHours()} onStart={phase=>{if(accountJourneyCurrent()&&isPhaseAvailable(phase,new Date().getHours()))beginCheckIn("personal_plan_or_phase_card",phase,completedToday.has(phase)?accountRenderDate:null);}}/> : undefined}
        accountExtras={accountJourney && accountPhotoAccess() ? <AccountDayExtras now={accountRenderNow} completed={completedToday} checkIns={checkIns.filter(regularCheckIn)}
          onPhase={openAccountPhase} onCapture={()=>{if(accountJourneyCurrent())openCapture();}} onSnack={()=>{if(accountJourneyCurrent())openFoodCapture("snack");}}/> : undefined}
        onRepeatMeal={moment=>accountJourney&&!accountPhotoAccess()?Promise.resolve(false):handleRepeatMeal(moment)} onCapture={(category) => {
        if (accountJourney) { openAccountPhoto(category); return; }
        if (!category) { openCapture(); return; }
        invalidateVoiceSubmission();
        setEditingMoment(null);
        setInitialMealCategory(category);
        setIsVisualMealOpen(true);
      }}
        onJournal={() => {if(!accountJourney||accountPhotoAccess())go("timeline");}} onJourneyJournal={() => {if(accountJourney&&(!accountJourneyCurrent()||accountFocusEpoch.current!==focusRenderEpoch))return;pendingNavigationFocus.current = "timeline-heading"; go("timeline"); }} onDiscoveries={() => {if(!accountJourney||accountPhotoAccess())go("type_analysis");}}
        onReviewToday={(date) => {
          // Defense at the route boundary: never redirect a stale Today
          // shortcut to yesterday, a newer day or the generic archive.
          const review = getGuestTodayReview(moments, checkIns, new Date(), journeyNamespace);
          if (!journeyAccess() || (accountJourney && !accountJourneyCurrent()) || review?.date !== date) return false;
          if(accountJourney)accountFocusReportOrigin.current=false;
          go("timeline", date, true);
          return true;
        }}
        onCheckIn={() => {if(!accountJourney || (journeyAccess() && accountJourneyCurrent())){if(accountJourney)invalidateVoiceSubmission();openVisualCheckIn(getVisualCheckInSession(new Date()));}}}
        onJourneyCheckIn={openJourneyCheckIn}
        onJourneyObservation={openJourneyObservation}
        onAccountJourneyFocus={accountPhotoAccess()?activateAccountFocus:undefined}
        onSelectMoment={moment=>{if(!accountJourney||accountPhotoAccess())selectMomentDetail(moment);}} />
    ) : (
      <TodayHomeView
        introProfile={personalScopeCurrent(scope)?introProfile:null}
        scope={scope}
        moments={localizedMoments}
        recordedMoments={moments}
        onReviewToday={reviewToday}
        onOpenAccountPhoto={accountPhotoAccess() ? openAccountPhoto : undefined}
        onOpenAccountJournal={accountPhotoAccess() ? date => {
          if (accountPhotoAccess() && activeTab === "today" && !mealFirst) reviewToday(date);
        } : undefined}
        checkIns={checkIns}
        onSelectMoment={selectMomentDetail}
        onOpenAddModal={openCapture}
        onOpenVoiceJournal={() => openVoiceJournal("today_home")}
        onOpenCheckInModal={(phase, targetDate) =>
          beginCheckIn(
            "today_phase_card",
            phase === "evening" && !targetDate && !completedToday.has("midday")
              ? null
              : phase,
            targetDate || null,
          )
        }
        onOpenSnack={() => openFoodCapture("snack")}
        onNavigateToCoach={() => go("coach")}
        onNavigateToTypeAnalysis={() => go("type_analysis")}
        onNavigateToTimeline={() => {
          pendingNavigationFocus.current = "timeline-heading";
          go("timeline");
        }}
        onSaveCheckIn={handleSaveCheckIn}
        onRepeatLatestMeal={handleRepeatMeal}
      />
    );

  if(!journalReady)return <main role="status" className="p-6">{language==="ar"?"جارٍ فتح السجل…":"Opening your journal…"}</main>;
  // The account badge is fixed above the app. Keep recovery below the
  // utility row, or reserve that row on mobile if verified utilities cannot open.
  const profileStorageAlert = activeTab!=="profile"&&introStorageError&&personalScopeCurrent(scope) ? (
    <aside role="alert" data-testid="personal-profile-storage-error" className={`p-3 text-sm bg-amber-50 text-amber-950 ${accountJourney&&!accountPhotoAccess()?"max-md:pt-14":""}`}>
      {language==="ar"?"تعذر فتح ملفك المحفوظ بأمان. لم تُحذف بياناتك. أعد تحميل الصفحة للمحاولة مجدداً.":"Your saved profile could not be opened safely. Your data has not been deleted. Reload the page to try again."}
      <button type="button" className={`ms-2 underline ${accountJourney?"max-md:flex max-md:w-fit max-md:min-h-11 max-md:min-w-11 max-md:items-center max-md:mt-2 max-md:ms-0 max-md:rounded-lg max-md:border max-md:border-amber-400 max-md:px-3 max-md:focus-visible:outline max-md:focus-visible:outline-2 max-md:focus-visible:outline-offset-2 max-md:focus-visible:outline-amber-900":""}`} onClick={()=>window.location.reload()}>{language==="ar"?"إعادة التحميل":"Reload page"}</button>
    </aside>
  ) : null;
  return (
    <div className="min-h-screen bg-[#F4EEE4] text-stone-900 pb-28 md:pb-0">
      {!accountJourney && profileStorageAlert}
      {!mealFirst && activeTab!=="profile" && !introStorageError && personalScopeCurrent(scope) && <VoiceFirstEntryOverlay
        scope={scope}
        hasProfile={Boolean(introProfile)}
        onProfileSaved={profile=>{if(personalScopeCurrent(scope))setIntroProfile(profile)}}
        onStart={() => {
          invalidateVoiceSubmission();
          trackUx({
            eventName: "flow_started",
            surface: "profile_onboarding",
            language,
            metadata: { source: "voice" },
          });
          setIsProfileOnboardingVoice(true);
          setIsVoiceCaptureOpen(true);
        }}
        onType={() => {
          invalidateVoiceSubmission();
          trackUx({
            eventName: "flow_started",
            surface: "profile_onboarding",
            language,
            metadata: { source: "type" },
          });
          setProfileIntroTranscript("");
          setIsProfileIntroOpen(true);
        }}
      />}
      {accountPhotoAccess() && <style>{`@media (max-width: 767px) { :root { scroll-padding-block-start: 8rem; scroll-padding-block-end: max(7rem, calc(env(safe-area-inset-bottom) + 6rem)); } }`}</style>}
      {accountJourney ? accountPhotoAccess() && <header data-testid="account-mobile-utilities" className="sticky top-0 z-30 md:hidden bg-[#FFFCF7]/95 backdrop-blur-xl border-b border-[#E7D9C8] px-3 pt-2 pb-2">
        {/* The first row leaves the logical end free for the existing fixed account badge. */}
        <div className="flex min-h-12 items-center"><LanguageChoice /></div>
        <div className="grid grid-cols-3 gap-1.5 pt-1.5 [&>span[role=alert]]:col-span-3">
          <button type="button" data-testid="primary-capture-button" onClick={()=>{if(accountPhotoAccess())openCapture();}} aria-label={t("add")} className="flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl bg-[#293D34] px-2 py-1 text-xs font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315F4F]"><Plus aria-hidden="true" className="h-5 w-5 shrink-0"/>{t("add")}</button>
          <button type="button" data-testid="mobile-coach-nav" onClick={()=>goFromAccountMobileNavigation("coach")} aria-current={activeTab==="coach"?"page":undefined} className="flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border border-[#E7D9C8] bg-[#FFFCF7] px-2 py-1 text-xs font-bold text-[#34453C] aria-[current=page]:bg-[#F5DFB7] aria-[current=page]:border-[#D1A76B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315F4F]"><MessageSquare aria-hidden="true" className="h-5 w-5 shrink-0"/>{t("navCoach")}</button>
          <PersonalDataExportButton scope={scope} surface="header" compact canExport={accountPhotoAccess} className="flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border border-[#E7D9C8] bg-[#FFFCF7] px-2 py-1 text-xs font-bold text-[#34453C] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315F4F]" iconClassName="h-5 w-5 shrink-0" />
        </div>
      </header> : <div className={`md:hidden ${photoJourney ? "relative flex items-center px-4 py-3" : "fixed z-40 top-3 start-3"}`}><LanguageChoice /></div>}
      {accountJourney && profileStorageAlert}
      <div className="rhythm-workspace">
        <Header
          scope={scope}
          showAccountProfile={accountPhotoAccess()}
          showAccountHistory={accountPhotoAccess()}
          activeTab={activeTab}
          setActiveTab={go}
          onOpenAddModal={openCapture}
          onGuestNavigate={goFromGuestNavigation}
          selectionOnly={mealFirst}
        />
        <div className="rhythm-workspace-content min-w-0">
          {momentPersistenceError && !isAddModalOpen && (
            <div
              role="alert"
              data-testid="moment-persistence-error"
              className="mx-auto mt-3 max-w-3xl rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950"
            >
              {getMomentPersistenceMessage(language, momentPersistenceError)}
            </div>
          )}
          <main
            id="rhythm-main"
            tabIndex={-1}
            className={`mx-auto ${activeTab === "today" ? "px-0 sm:px-4 lg:px-6 pt-0 sm:pt-5" : "px-3 sm:px-4 lg:px-6 py-4 sm:py-6"} max-w-7xl`}
          >
            {content}
          </main>
        </div>
      </div>
      {!accountJourney && !mealFirst && activeTab !== "coach" && (
        <button
          type="button"
          data-testid="mobile-coach-nav"
          onClick={() => go("coach")}
          className="fixed z-30 bottom-24 right-4 md:hidden rounded-full bg-[#526B48] text-white px-4 py-3 text-xs font-black shadow-[0_12px_28px_rgba(82,107,72,.35)]"
        >
          {t("navCoach")}
        </button>
      )}
      <MobileBottomNav
        activeTab={activeTab}
        setActiveTab={go}
        scope={scope}
        onCapture={openCapture}
        favoriteCount={0}
        onGuestNavigate={goFromGuestNavigation}
        selectionOnly={mealFirst}
        accountAccess={accountJourney ? accountPhotoAccess : undefined}
        onAccountNavigate={accountJourney ? goFromAccountMobileNavigation : undefined}
      />
      <CaptureChoiceModal
        isOpen={isCaptureOpen}
        onClose={() => setIsCaptureOpen(false)}
        onFood={() => {
          trackUx({
            eventName: "capture_choice_selected",
            surface: "capture_choice",
            language,
            metadata: { step: "food" },
          });
          openFoodCapture(null, true);
        }}
        onText={() => openFoodCapture(null, true)}
        onSelectRotation={(category, title) =>
          openFoodCapture(category, true, title)
        }
        onTellCary={() => openVoiceJournal("capture_choice")}
        moments={moments}
        onRepeat={async moment=>{const result=await handleRepeatMeal(moment);if(result)go("today");return result;}}
      />
      <VoiceCaptureModal
        isOpen={isVoiceCaptureOpen}
        mode={isProfileOnboardingVoice ? "profile" : "journal"}
        onClose={() => {
          invalidateVoiceSubmission();
          setIsVoiceCaptureOpen(false);
          setIsProfileOnboardingVoice(false);
        }}
        onBack={() => {
          invalidateVoiceSubmission();
          setIsVoiceCaptureOpen(false);
          const destination = getVoiceBackDestination(isProfileOnboardingVoice);
          if (destination === "onboarding-entry") {
            setIsProfileOnboardingVoice(false);
            setProfileIntroTranscript("");
            setIsProfileIntroOpen(false);
          } else setIsCaptureOpen(true);
        }}
        onTranscript={async (text) => {
          if(scope&&!personalScopeCurrent(scope))return;
          setIsVoiceCaptureOpen(false);
          if (isProfileOnboardingVoice) {
            invalidateVoiceSubmission();
            setIsProfileOnboardingVoice(false);
            setProfileIntroTranscript(text);
            setIsProfileIntroOpen(true);
            return;
          }
          const submissionId = voiceSubmissionSession.current.begin();
          const timeOfDay = getCurrentPhase(new Date().getHours());
          const result = await processVoiceCheckIn(
            text,
            timeOfDay,
            undefined,
            language,
          );
          if (!voiceSubmissionSession.current.isCurrent(submissionId)|| (scope&&!personalScopeCurrent(scope))) return;
          const data = result.extractedData || {};
          const items = Array.isArray(data.mealItems)
            ? data.mealItems.filter(
                (v): v is string =>
                  typeof v === "string" && v.trim().length > 0,
              )
            : [];
          const clarification =
            typeof data.clarificationQuestion === "string"
              ? data.clarificationQuestion.trim()
              : "";
          const category = (
            [
              "breakfast",
              "lunch",
              "dinner",
              "snack",
              "coffee",
              "dessert",
            ] as const
          ).includes(data.mealCategory as any)
            ? (data.mealCategory as import("./types").MomentCategory)
            : null;
          if (clarification && items.length) {
            if (voiceSubmissionSession.current.finish(submissionId))
              openFoodCapture(
                category,
                true,
                "",
                items,
                data.clarificationKind === "regional_portion" ? text : data.mealContext || "",
                text,
                false,
                language === "ar" ? arabicGeneratedCopy(clarification) ?? "راجع تفاصيل الوجبة وأضف ما ينقصها قبل الحفظ." : clarification,
                data.clarificationKind === "regional_portion",
              );
            return;
          }
          // Journal persistence must never run for a superseded request.
          if (await applyVoiceJournal(result, text, submissionId)) {
            voiceSubmissionSession.current.finish(submissionId);
            return;
          }
          if (items.length === 0) {
            if(scope&&!personalScopeCurrent(scope))return;
            const intent = await classifyVoiceIntent(text, language);
            // The second async request is subject to the same submission identity.
            if (!voiceSubmissionSession.current.isCurrent(submissionId)|| (scope&&!personalScopeCurrent(scope))) return;
            if (intent.intent === "profile_goal" && intent.confidence >= 0.65) {
              if (voiceSubmissionSession.current.finish(submissionId)) {
                trackUx({
                  eventName: "flow_started",
                  surface: "profile_onboarding",
                  language,
                  metadata: { source: "voice_intent" },
                });
                setProfileIntroTranscript(text);
                setIsProfileIntroOpen(true);
              }
              return;
            }
          }
          if (voiceSubmissionSession.current.finish(submissionId))
            openFoodCapture(
              category,
              true,
              "",
              items,
              data.mealContext || "",
              text,
              items.length === 0,
            );
        }}
      />
      <ProfileIntroModal
        scope={scope}
        isOpen={isProfileIntroOpen&&!introStorageError&&personalScopeCurrent(scope)}
        initialTranscript={profileIntroTranscript}
        onClose={() => {
          trackUx({
            eventName: "flow_finished",
            surface: "profile_onboarding",
            language,
            outcome: "cancelled",
          });
          setIsProfileIntroOpen(false);
          setProfileIntroTranscript("");
        }}
        onSaved={profile => {
          if(!personalScopeCurrent(scope))return;
          setIntroProfile(profile);
          trackUx({
            eventName: "flow_finished",
            surface: "profile_onboarding",
            language,
            outcome: "completed",
          });
          setIsProfileIntroOpen(false);
          setProfileIntroTranscript("");
        }}
      />
      <AddMomentModal
        isOpen={isAddModalOpen}
        onClose={cancelMeal}
        onBack={addModalHasBack ? backFromMeal : undefined}
        onSave={data=>handleSaveMoment(data,historyEditGuard)}
        editingMoment={editingMoment}
        moments={moments}
        initialCategory={initialMealCategory}
        initialText={initialMealText}
        initialItems={initialMealItems}
        initialNotes={initialMealNotes}
        initialVoiceTranscript={initialVoiceTranscript}
        clarificationQuestion={mealClarificationQuestion}
        isRegionalPortionQuestion={isRegionalPortionQuestion}
        voiceUnderstandingFailed={voiceUnderstandingFailed}
        completedMealCategories={
          new Set(
            Array.from(completedToday).map((p) =>
              p === "morning"
                ? "breakfast"
                : p === "midday"
                  ? "lunch"
                  : "dinner",
            ),
          )
        }
      />
      <CatchUpMiddayCheckInModal
        isOpen={isMiddayCatchUpOpen}
        onClose={cancelCheckin}
        onSaveCheckIn={handleSaveCheckIn}
      />
      <DailyCheckInModal
        isOpen={isCheckInModalOpen}
        onClose={cancelCheckin}
        onSaveCheckIn={handleSaveCheckIn}
        existingCheckInsCount={checkIns.length}
        existingCheckIn={editingCheckIn}
        phase={requestedPhase}
        targetDate={requestedCheckInDate}
      />
      {photoJourney && journeyDraft && <JourneyObservationDialog key={journeyDraft.epoch} session={journeyDraft} locale={language === "ar" ? "ar" : "en"}
        onClose={() => closeJourneyDraft(journeyDraft.epoch)} onSave={async answer => {
          const epoch = journeyDraft.epoch;
          if (!scope || (scope.mode !== "guest" && scope.mode !== "account") || (accountJourney && !accountPhotoAccess())) return "conflict";
          try {
            return await scopedJournal(scope, () => {
              const assertCurrent = () => { if (journeyEpoch.current !== epoch || (accountJourney && (!accountPhotoAccess()||journeyDraft.routeMode!==journeyModeRef.current))) throw new JournalConflict(); assertScope(scope); };
              assertCurrent();
              const durable = readJournal();
              const result = saveJourneyObservation(localStorage, durable.checkIns, journeyDraft, answer, new Date(), assertCurrent);
              if (result.ok === false) return result.reason;
              assertCurrent();
              updateJournal({ ...durable, checkIns: result.rows });
              window.dispatchEvent(new Event("rhythm-journal-saved"));
              return true;
            });
          } catch (error) { return error instanceof JournalConflict ? "conflict" : "unknown"; }
        }} />}
      {photoJourney && visualCheckIn && (
        <VisualCheckInDialog namespace={journeyNamespace} initialConflict={visualCheckIn.initialConflict} key={visualCheckIn.epoch} session={visualCheckIn} energyOnly={Boolean(visualCheckIn.energyOnlyAt)} journeyTarget={visualCheckIn.journeyTarget}
          checkIns={visualCheckIn.energyOnlyAt ? eligibleGuestSleepEnergyCheckIns(checkIns, visualCheckIn.energyOnlyAt, journeyNamespace) : checkIns}
          moments={localizedMoments}
          onCancel={() => { if(visualEpoch.current!==visualCheckIn.epoch)return; visualEpoch.current++; visualBaseline.current = null; visualRetry.current = null; setVisualCheckIn(null); }}
          onSave={async delta => {
            const baseline=visualBaseline.current;
            const epoch=visualCheckIn.epoch;
            try {
              // The selected journey target is locked for the lifetime of this dialog.
              // Do not let a stale phase/date silently publish another observation.
              const target = visualCheckIn.journeyTarget;
              const now = new Date();
              const actual = getVisualCheckInSession(now);
              if(visualCheckIn.initialConflict)return "conflict";
              if(accountJourney && (visualCheckIn.routeMode!==journeyModeRef.current || actual.date!==visualCheckIn.date || actual.energyPhase!==visualCheckIn.energyPhase || actual.sleepAvailable!==visualCheckIn.sleepAvailable))return "expired";
              if (target) {
                const session = getVisualCheckInSession(now);
                if (session.date !== visualCheckIn.date || !canSelectJourneyStep(target, session)) return "expired";
                if (delta.meal !== undefined ||
                    (target === "sleep" ? delta.energy !== undefined :
                      delta.sleepDuration !== undefined || delta.wakeFeeling !== undefined || delta.energyPhase !== target))
                  return "changed";
              }
              return await scopedJournal(scope, () => {
                if (!baseline || !scope || visualEpoch.current !== epoch || (accountJourney && !accountPhotoAccess())) return "conflict";
                const assertCurrent = () => {
                  const currentSession=getVisualCheckInSession(new Date());
                  if (visualEpoch.current !== epoch || (accountJourney && (!accountPhotoAccess()||visualCheckIn.routeMode!==journeyModeRef.current||currentSession.date!==visualCheckIn.date||currentSession.energyPhase!==visualCheckIn.energyPhase||currentSession.sleepAvailable!==visualCheckIn.sleepAvailable))) throw new JournalConflict();
                  assertScope(scope);
                };
                const retry = visualRetry.current;
                if (retry === "unknown") return "unknown";
                assertCurrent();
                let durable: CaryMemorySnapshot;
                let rawBefore: VisualJournalRaw;
                try { durable = readJournal(); rawBefore = readVisualJournalRaw(localStorage); }
                catch { visualRetry.current = "unknown"; return "unknown"; }
                if (retry) {
                  if (retry.epoch !== epoch || retry.generation !== scope.generation ||
                      retry.delta !== JSON.stringify(delta) || !equalVisualJournalRaw(retry.raw, rawBefore)) {
                    visualRetry.current = "unknown";
                    return "unknown";
                  }
                } else {
                  if (delta.meal && (delta.meal.hunger !== undefined || delta.meal.fullness !== undefined)) {
                    const before = baseline.moments.find(row => row.id === delta.meal?.id);
                    if (!before) return "changed";
                    requireCurrent(durable.moments, before);
                  }
                  const affectedPhases = [
                    ...(delta.sleepDuration !== undefined || delta.wakeFeeling !== undefined ? ["morning"] : []),
                    ...(delta.energy !== undefined && delta.energyPhase ? [delta.energyPhase] : []),
                  ];
                  for (const phase of affectedPhases) {
                    const relevant = (rows: DailyCheckIn[]) => rows.filter(row => row.date === delta.date && row.timeOfDay === phase);
                    if (JSON.stringify(relevant(baseline.checkIns)) !== JSON.stringify(relevant(durable.checkIns))) return "conflict";
                  }
                }
                // Validate date/phase for the original answers even if only one side needs retry.
                if (retry && (getVisualCheckInSession(new Date()).date !== delta.date ||
                    (delta.energy !== undefined && getVisualCheckInSession(new Date()).energyPhase !== delta.energyPhase) ||
                    ((delta.sleepDuration !== undefined || delta.wakeFeeling !== undefined) && !getVisualCheckInSession(new Date()).sleepAvailable))) { visualRetry.current = "unknown"; return "unknown"; }
                const result = saveVisualCheckIn(localStorage, durable, retry ? retry.remaining : delta, new Date(),
                  { refreshEnergyClock: Boolean(visualCheckIn.energyOnlyAt), namespace:journeyNamespace }, assertCurrent, rawBefore);
                try { assertCurrent(); } catch { visualRetry.current = "unknown"; return "unknown"; }
                if (result.ok === false && result.reason !== "partial" && result.reason !== "unknown") {
                  // A retry which rolls back to its own partial preimage is still partial.
                  if (retry) {
                    if (result.reason === "storage") return "partial";
                    visualRetry.current = "unknown";
                    return "unknown";
                  }
                  return result.reason;
                }
                if (result.ok === false && result.reason === "unknown") visualRetry.current = "unknown";
                try {
                  const observed = readJournal();
                  const rawObserved = readVisualJournalRaw(localStorage);
                  assertCurrent();
                  if (JSON.stringify(JSON.parse(rawObserved[0] ?? "[]")) !== JSON.stringify(observed.moments) ||
                      JSON.stringify(JSON.parse(rawObserved[1] ?? "[]")) !== JSON.stringify(observed.checkIns)) {
                    visualRetry.current = "unknown"; return "unknown";
                  }
                  if (JSON.stringify(durable.moments) !== JSON.stringify(observed.moments) ||
                      JSON.stringify(durable.checkIns) !== JSON.stringify(observed.checkIns)) {
                    updateJournal(observed);
                    window.dispatchEvent(new Event("rhythm-journal-saved"));
                  }
                  if (!("data" in result)) return "unknown";
                  if (JSON.stringify(observed.moments) !== JSON.stringify(result.data.moments) ||
                      JSON.stringify(observed.checkIns) !== JSON.stringify(result.data.checkIns) ||
                      !equalVisualJournalRaw(rawObserved, result.raw)) {
                    visualRetry.current = "unknown";
                    return "unknown";
                  }
                  if (result.ok === false) {
                    const remaining = rawBefore[0] !== result.raw[0]
                      ? { ...delta, meal: undefined }
                      : { ...delta, sleepDuration: undefined, wakeFeeling: undefined, energy: undefined };
                    visualRetry.current = { epoch, generation: scope.generation, raw: result.raw, delta: JSON.stringify(delta), remaining };
                    return "partial";
                  }
                  visualRetry.current = null;
                  return true;
                } catch {
                  visualRetry.current = "unknown";
                  return "unknown";
                }
              });
            } catch (error) {
              if (visualEpoch.current !== epoch) return "conflict";
              if (visualRetry.current || !(error instanceof JournalConflict)) { visualRetry.current = "unknown"; return "unknown"; }
              return "conflict";
            }
          }}
        />
      )}
      {isVisualMealOpen && (
        <VisualMealDialog initialCategory={initialMealCategory} initialMoment={editingMoment}
          accountJournal={scope?.mode === "account"}
          onSave={data => handleSaveMoment(data, () => scope?.mode !== "account" || (
            mealEditorMounted.current && mealSaveEpoch.current === visualAccountSaveEpoch && personalScopeCurrent(scope) && historyEditGuard() &&
            (!accountMealDraft.current || (accountMealDraft.current.epoch===visualAccountSaveEpoch && accountMealDraft.current.date===getLocalDateKey() && accountMealDraft.current.mode===journeyModeRef.current && (!accountMealDraft.current.phase || accountMealDraft.current.phase===getCurrentPhase(new Date().getHours()))))
          ))}
          onClose={() => {
            if (scope?.mode === "account" && mealSaveEpoch.current !== visualAccountSaveEpoch) return;
            historyEditOrigin.current=null;
            mealSaveEpoch.current++;
            accountMealDraft.current=null;
            setIsVisualMealOpen(false);
            setEditingMoment(null);
            mealStartedAt.current = null;
          }} />
      )}
      <MomentDetailModal
        moment={selectedMomentDetail}
        selectionOnly={mealFirst}
        canInteract={historyDetailRender?historyDetailGuard:undefined}
        retainEditOrigin={Boolean(historyDetailRender)}
        onClose={() => {if(historyDetailRender&&historyDetailOrigin.current!==historyDetailRender)return;historyDetailOrigin.current=null;detailBaseline.current = null;setSelectedMomentDetail(null);}}
        onEdit={mealFirst && !selectedMomentDetail?.mealSelection ? undefined : (m) => {
          if(!historyDetailGuard())return;
          invalidateVoiceSubmission();
          setSelectedMomentDetail(null);
          if(historyDetailRender){historyEditOrigin.current=historyDetailRender;historyDetailOrigin.current=null;mealSaveEpoch.current++;}
          setEditingMoment(detailBaseline.current?.id === m.id ? detailBaseline.current : (moments.find((moment) => moment.id === m.id) ?? m));
          mealStartedAt.current = Date.now();
          if (!mealFirst) trackUx({
            eventName: "flow_started",
            surface: "meal_editor",
            language,
            metadata: { source: "edit" },
          });
          if (mealFirst || m.mealSelection) {
            setInitialMealCategory(null);
            setIsVisualMealOpen(true);
          } else setIsAddModalOpen(true);
        }}
        onShare={text => scopedJournal(scope, () => {
          const moment=detailBaseline.current;
          if(!moment||!historyDetailGuard())throw new JournalConflict();
          requireCurrent(readJournal().moments,moment);
          return copyMealShareText(text,navigator.clipboard);
        })}
        onDelete={id=>handleDeleteMoment(id,historyDetailGuard)}
        onToggleFavorite={id=>handleToggleFavorite(id,historyDetailGuard)}
        onRepeat={async moment=>{const result=await handleRepeatMeal(moment,historyDetailGuard,historyDetailRender?detailBaseline.current??undefined:undefined);if(result&&historyDetailGuard())go("today");return result;}}
      />
    </div>
  );
}
