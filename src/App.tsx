/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { arabicGeneratedCopy } from "./utils/momentCardCopy";
import React from "react";
import { FoodMoment, ActiveTab, DailyCheckIn, TimeOfDayPhase } from "./types";
import { Header } from "./components/Header";
import { LanguageChoice } from "./components/LanguagePicker";
import { VisualMealDialog } from "./components/VisualMealDialog";
import { VisualSleepEnergyDiscoveries } from "./components/VisualSleepEnergyDiscoveries";
import { eligibleGuestSleepEnergyCheckIns, getGuestSleepEnergy } from "./utils/guestSleepEnergy";
import { VisualCheckInDialog } from "./components/VisualCheckInDialog";
import { canSelectJourneyStep, type JourneyCheckInTarget } from "./utils/guestDayJourney";
import { getVisualCheckInSession, saveVisualCheckIn, type VisualCheckInSession } from "./utils/visualCheckIn";
import { VisualMealToday } from "./components/VisualMealToday";
import { visualMealImage, visualMealTitle } from "./utils/visualMealCatalog";
import { MobileBottomNav } from "./components/MobileBottomNav";
import { AddMomentModal } from "./components/AddMomentModal";
import { MomentDetailModal } from "./components/MomentDetailModal";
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
import { getGuestTodayReview } from "./utils/guestDayReview";
import { countInsightsObservedDays } from "./utils/insightsObservedDays";
import { getDishPhoto } from "./utils/dishPhoto";
import { getCheckInMomentCopy } from "./utils/checkInMomentLocalization";
import {
  CHECKIN_SOURCE_TAG,
  reconcileCheckInFromMomentEdit,
  reconcileCheckInMoments,
} from "./utils/checkInMomentState";
import { createEntityId } from "./utils/entityId";
import { localizeCheckInMoment } from "./utils/localizeCheckInMoment";
import { getCurrentPhase } from "./utils/phaseAvailability";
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

const STORAGE_KEY = "nimmapp_moments_v1";
const SEEDED_CHECKIN_IDS = new Set(["checkin-1", "checkin-2", "checkin-3"]);

export default function App({
  mealFirst = false,
  openFirstMeal = false,
  consumeFirstMeal,
}: {
  mealFirst?: boolean;
  openFirstMeal?: boolean;
  consumeFirstMeal?: () => void;
} = {}) {
  const { language, t } = useLanguage();
  const [moments, setMoments] = React.useState<FoodMoment[]>(() => {
    try {
      const stored =
        localStorage.getItem(STORAGE_KEY) ||
        localStorage.getItem("food_journey_moments_v1");
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error("Failed to load moments from localStorage", e);
    }
    return [];
  });
  const [checkIns, setCheckIns] = React.useState<DailyCheckIn[]>(() => {
    try {
      const stored =
        localStorage.getItem(STORAGE_KEY_CHECKINS) ||
        localStorage.getItem("getyourcoach_checkins_v1");
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error("Failed to load check-ins from localStorage", e);
    }
    return [];
  });
  const [momentPersistenceError, setMomentPersistenceError] = React.useState<
    "quota" | "storage" | null
  >(null);
  const persistedMoments = React.useRef<FoodMoment[] | null>(null);
  const persistedCheckIns = React.useRef<DailyCheckIn[] | null>(null);
  React.useEffect(() => {
    if (persistedMoments.current === moments) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(moments));
    } catch (e) {
      console.error("Failed to save moments", e);
    }
  }, [moments]);
  React.useEffect(() => {
    if (persistedCheckIns.current === checkIns) return;
    try {
      localStorage.setItem(STORAGE_KEY_CHECKINS, JSON.stringify(checkIns));
    } catch (e) {
      console.error("Failed to save check-ins", e);
    }
  }, [checkIns]);
  const localizedMoments = React.useMemo(
    () => moments.map((moment) => moment.mealSelection
      ? { ...moment, title: visualMealTitle(moment, language), imageUrl: visualMealImage(moment) }
      : localizeCheckInMoment(moment, language)),
    [moments, language],
  );

  const [activeTab, setActiveTab] = React.useState<ActiveTab>("today");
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
  const [visualCheckIn, setVisualCheckIn] = React.useState<(VisualCheckInSession & { energyOnlyAt?: Date; journeyTarget?: JourneyCheckInTarget }) | null>(null);
  const pendingNavigationFocus = React.useRef<"today-visual-discoveries" | "guest-sleep-energy-heading" | "timeline-heading" | "rhythm-main" | "guest-today-review" | null>(null);
  React.useLayoutEffect(() => {
    const target = pendingNavigationFocus.current;
    if (!target) return;
    pendingNavigationFocus.current = null;
    const heading = target === "rhythm-main" ? document.getElementById(target) : document.querySelector<HTMLElement>(`[data-testid="${target}"]`);
    if (target === "guest-today-review") {
      const destination = heading ?? document.querySelector<HTMLElement>('[data-testid="guest-today-heading"]');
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
    if ((target === "timeline-heading" || target === "rhythm-main") && heading) {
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
  const mealStartedAt = React.useRef<number | null>(null);
  const checkinStartedAt = React.useRef<number | null>(null);
  // Full Voice AI work may outlive its recorder; newer interaction wins.
  const voiceSubmissionSession = React.useRef(createVoiceSubmissionSession());
  const invalidateVoiceSubmission = () =>
    voiceSubmissionSession.current.invalidate();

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
    const today = getLocalDateKey();
    return new Set(
      checkIns
        .filter((c) => c.date === today && !SEEDED_CHECKIN_IDS.has(c.id))
        .map((c) => c.timeOfDay),
    );
  }, [checkIns]);

  const beginCheckIn = React.useCallback(
    (
      source = "unknown",
      phase: TimeOfDayPhase | null = null,
      targetDate: string | null = null,
    ) => {
      invalidateVoiceSubmission();
      checkinStartedAt.current = Date.now();
      setRequestedPhase(phase);
      setRequestedCheckInDate(targetDate);
      const date = targetDate || getLocalDateKey();
      setEditingCheckIn(
        phase
          ? (checkIns.find(
              (c) =>
                c.date === date &&
                c.timeOfDay === phase &&
                !SEEDED_CHECKIN_IDS.has(c.id),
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

  const handleSaveMoment = (
    momentData: Omit<FoodMoment, "id" | "createdAt">,
  ) => {
    const editedMoment = editingMoment
      ? {
          ...momentData,
          id: editingMoment.id,
          createdAt: editingMoment.createdAt,
        }
      : null;
    const nextMoments = editingMoment
      ? moments.map((m) => (m.id === editingMoment.id ? editedMoment! : m))
      : [
          {
            ...momentData,
            id: `moment-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            createdAt: Date.now(),
          },
          ...moments,
        ];
    const persistence = persistMoments(nextMoments);
    if (persistence.ok === false) {
      setMomentPersistenceError(persistence.reason);
      return persistence.reason;
    }
    setMomentPersistenceError(null);
    setMoments(nextMoments);
    if (editingMoment && editedMoment)
      setCheckIns((prev) =>
        reconcileCheckInFromMomentEdit(prev, editingMoment, editedMoment),
      );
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

  const handleSaveCheckIn = (
    checkInData: Omit<DailyCheckIn, "id" | "createdAt">,
  ) => {
    const now = Date.now();
    const newCheckIn: DailyCheckIn = {
      ...editingCheckIn,
      ...checkInData,
      id: editingCheckIn?.id ?? createEntityId("user-checkin", now),
      createdAt: editingCheckIn?.createdAt ?? now,
    };
    const previousCheckIns = checkIns.filter(
      (c) =>
        c.date === checkInData.date &&
        c.timeOfDay === checkInData.timeOfDay &&
        !SEEDED_CHECKIN_IDS.has(c.id),
    );
    const nextCheckIns = [
      newCheckIn,
      ...checkIns.filter(
        (c) =>
          !(
            c.date === checkInData.date &&
            c.timeOfDay === checkInData.timeOfDay &&
            !SEEDED_CHECKIN_IDS.has(c.id)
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
        moments, previousCheckIns, checkInData.date, checkInData.timeOfDay, newMoment,
      );
    } else if (previousCheckIns.length) {
      const reconciled = reconcileCheckInMoments(
        moments, previousCheckIns, checkInData.date, checkInData.timeOfDay,
      );
      if (reconciled.length !== moments.length) nextMoments = reconciled;
    }
    const persistence = persistCheckIn(nextCheckIns, nextMoments);
    if (persistence.ok === false) return persistence.reason;
    persistedCheckIns.current = nextCheckIns;
    setCheckIns(nextCheckIns);
    if (nextMoments) {
      persistedMoments.current = nextMoments;
      setMoments(nextMoments);
    }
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

  const applyVoiceJournal = React.useCallback(
    (
      result: Awaited<ReturnType<typeof processVoiceCheckIn>>,
      transcript: string,
    ) => {
      const journal = buildVoiceJournalEntries(result, transcript, language);
      if (journal.moments.length)
        setMoments((prev) => mergeVoiceMoments(prev, journal.moments));
      if (journal.checkIns.length)
        setCheckIns((prev) =>
          mergeVoiceCheckIns(prev, journal.checkIns, SEEDED_CHECKIN_IDS),
        );
      if (journal.moments.length || journal.checkIns.length) {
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
    },
    [language],
  );

  const cancelMeal = () => {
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
  const handleDeleteMoment = (id: string) => {
    invalidateVoiceSubmission();
    const moment = moments.find((m) => m.id === id);
    const sourceCheckInId = moment?.tags
      .find((tag) => tag.startsWith(CHECKIN_SOURCE_TAG))
      ?.slice(CHECKIN_SOURCE_TAG.length);
    setMoments((prev) => prev.filter((m) => m.id !== id));
    if (sourceCheckInId)
      setCheckIns((prev) =>
        prev.map((checkIn) =>
          checkIn.id === sourceCheckInId
            ? { ...checkIn, food: undefined }
            : checkIn,
        ),
      );
    if (selectedMomentDetail?.id === id) setSelectedMomentDetail(null);
  };
  const handleToggleFavorite = (id: string) => {
    invalidateVoiceSubmission();
    setMoments((prev) =>
      prev.map((m) => (m.id === id ? { ...m, isFavorite: !m.isFavorite } : m)),
    );
    if (selectedMomentDetail?.id === id)
      setSelectedMomentDetail((prev) =>
        prev ? { ...prev, isFavorite: !prev.isFavorite } : null,
      );
  };
  const handleRepeatMeal = (moment: FoodMoment) => {
    invalidateVoiceSubmission();
    setMoments((prev) => [repeatMeal(moment), ...prev]);
  };
  const go = (tab: ActiveTab, reviewDate: string | null = null, fromGuestToday = false) => {
    setInitialJournalReviewDate(!mealFirst && tab === "timeline" ? reviewDate : null);
    invalidateVoiceSubmission();
    setInitialGuestReviewDate(mealFirst && tab === "timeline" ? reviewDate : null);
    setGuestReviewFromToday(mealFirst && tab === "timeline" && reviewDate !== null && fromGuestToday);
    setCoachDraft("");
    if (mealFirst) {
      if (tab === "type_analysis" && activeTab !== "type_analysis") pendingNavigationFocus.current = "guest-sleep-energy-heading";
      if (tab === "today" && activeTab === "type_analysis") pendingNavigationFocus.current = "today-visual-discoveries";
      setActiveTab(tab === "timeline" || tab === "type_analysis" ? tab : "today");
      return;
    }
    setActiveTab(tab === "type_analysis" || tab === "timeline" || tab === "coach" ? tab : "today");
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
    invalidateVoiceSubmission();
    const draft = buildDiscoveryCoachDraft(observation, language);
    if (!draft) return;
    setCoachDraft(draft);
    setInitialJournalReviewDate(null);
    setActiveTab("coach");
  };

  const content =
    activeTab === "type_analysis" && mealFirst ? (
      <VisualSleepEnergyDiscoveries moments={moments} checkIns={checkIns} onBack={() => go("today")}
        onReviewDay={(date) => go("timeline", date)}
        onEnergy={() => {
          const now = new Date();
          if (getGuestSleepEnergy(checkIns, now).energyAction === "available")
            setVisualCheckIn({ ...getVisualCheckInSession(now), energyOnlyAt: now });
        }}
      />
    ) : activeTab === "type_analysis" ? (
      <NutritionTypeAnalysisView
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
        onSelectMoment={setSelectedMomentDetail}
        onOpenAddModal={openCapture}
        selectionOnly={mealFirst}
        initialReviewDate={initialJournalReviewDate}
        initialGuestReviewDate={initialGuestReviewDate}
        onReturnToToday={mealFirst && guestReviewFromToday ? () => {
          pendingNavigationFocus.current = "guest-today-review";
          go("today");
        } : undefined}
      />
    ) : activeTab === "coach" ? (
      <FoodCoachView
        moments={localizedMoments}
        checkIns={checkIns}
        onOpenAddModal={openCapture}
        onOpenCheckInModal={() => beginCheckIn("coach")}
        onSelectMoment={setSelectedMomentDetail}
        onNavigateToTimeline={() => go("timeline")}
        onNavigateToTypeAnalysis={() => go("type_analysis")}
        prefillQuestion={coachDraft}
      />
    ) : mealFirst ? (
      <VisualMealToday moments={localizedMoments} recordedMoments={moments} checkIns={checkIns} onRepeatMeal={handleRepeatMeal} onCapture={(category) => {
        if (!category) { openCapture(); return; }
        invalidateVoiceSubmission();
        setEditingMoment(null);
        setInitialMealCategory(category);
        setIsVisualMealOpen(true);
      }}
        onJournal={() => go("timeline")} onJourneyJournal={() => { pendingNavigationFocus.current = "timeline-heading"; go("timeline"); }} onDiscoveries={() => go("type_analysis")}
        onReviewToday={(date) => {
          // Defense at the route boundary: never redirect a stale Today
          // shortcut to yesterday, a newer day or the generic archive.
          const review = getGuestTodayReview(moments, checkIns, new Date());
          if (!mealFirst || activeTab !== "today" || review?.date !== date) return false;
          go("timeline", date, true);
          return true;
        }}
        onCheckIn={() => setVisualCheckIn(getVisualCheckInSession(new Date()))}
        onJourneyCheckIn={(target, rendered) => {
          const now = new Date();
          const session = getVisualCheckInSession(now);
          if (session.date !== rendered.date || session.sleepAvailable !== rendered.sleepAvailable ||
              session.energyPhase !== rendered.energyPhase || !canSelectJourneyStep(target, session)) return;
          setVisualCheckIn({ ...session, journeyTarget: target, ...(target !== "sleep" ? { energyOnlyAt: now } : {}) });
        }}
        onSelectMoment={setSelectedMomentDetail} />
    ) : (
      <TodayHomeView
        moments={localizedMoments}
        recordedMoments={moments}
        onReviewToday={(date) => {
          // Recheck at click time; a stale Today action must not review yesterday.
          if (date === getLocalDateKey() && countInsightsObservedDays(moments.filter(m => m.date === date)) > 0) {
            go("timeline", date);
          } else {
            pendingNavigationFocus.current = "timeline-heading";
            go("timeline");
          }
        }}
        checkIns={checkIns}
        onSelectMoment={setSelectedMomentDetail}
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

  return (
    <div className="min-h-screen bg-[#F4EEE4] text-stone-900 pb-28 md:pb-0">
      {!mealFirst && <VoiceFirstEntryOverlay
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
      <div className={`md:hidden ${mealFirst ? "relative flex items-center px-4 py-3" : "fixed z-40 top-3 start-3"}`}>
        <LanguageChoice />
      </div>
      <div className="rhythm-workspace">
        <Header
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
      {!mealFirst && activeTab !== "coach" && (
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
        onCapture={openCapture}
        favoriteCount={0}
        onGuestNavigate={goFromGuestNavigation}
        selectionOnly={mealFirst}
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
          if (!voiceSubmissionSession.current.isCurrent(submissionId)) return;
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
          if (applyVoiceJournal(result, text)) {
            voiceSubmissionSession.current.finish(submissionId);
            return;
          }
          if (items.length === 0) {
            const intent = await classifyVoiceIntent(text, language);
            // The second async request is subject to the same submission identity.
            if (!voiceSubmissionSession.current.isCurrent(submissionId)) return;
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
        isOpen={isProfileIntroOpen}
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
        onSaved={() => {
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
        onSave={handleSaveMoment}
        editingMoment={editingMoment}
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
      {mealFirst && visualCheckIn && (
        <VisualCheckInDialog session={visualCheckIn} energyOnly={Boolean(visualCheckIn.energyOnlyAt)} journeyTarget={visualCheckIn.journeyTarget}
          checkIns={visualCheckIn.energyOnlyAt ? eligibleGuestSleepEnergyCheckIns(checkIns, visualCheckIn.energyOnlyAt) : checkIns}
          moments={localizedMoments}
          onCancel={() => setVisualCheckIn(null)}
          onSave={delta => {
            try {
              // The selected journey target is locked for the lifetime of this dialog.
              // Do not let a stale phase/date silently publish another observation.
              const target = visualCheckIn.journeyTarget;
              const now = new Date();
              if (target) {
                const session = getVisualCheckInSession(now);
                if (session.date !== visualCheckIn.date || !canSelectJourneyStep(target, session)) return "expired";
                if (delta.meal !== undefined ||
                    (target === "sleep" ? delta.energy !== undefined :
                      delta.sleepDuration !== undefined || delta.wakeFeeling !== undefined || delta.energyPhase !== target))
                  return "changed";
              }
              const result = saveVisualCheckIn(localStorage, { checkIns, moments }, delta, now,
                { refreshEnergyClock: Boolean(visualCheckIn.energyOnlyAt) });
              if (result.ok === false) return result.reason;
              setCheckIns(result.data.checkIns);
              setMoments(result.data.moments);
              return true;
            } catch {
              return "storage";
            }
          }}
        />
      )}
      {isVisualMealOpen && (
        <VisualMealDialog initialCategory={initialMealCategory} initialMoment={editingMoment}
          onSave={handleSaveMoment}
          onClose={() => { setIsVisualMealOpen(false); setEditingMoment(null); mealStartedAt.current = null; }} />
      )}
      <MomentDetailModal
        moment={selectedMomentDetail}
        selectionOnly={mealFirst}
        onClose={() => setSelectedMomentDetail(null)}
        onEdit={mealFirst && !selectedMomentDetail?.mealSelection ? undefined : (m) => {
          invalidateVoiceSubmission();
          setSelectedMomentDetail(null);
          setEditingMoment(moments.find((moment) => moment.id === m.id) ?? m);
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
        onDelete={handleDeleteMoment}
        onToggleFavorite={handleToggleFavorite}
      />
    </div>
  );
}
