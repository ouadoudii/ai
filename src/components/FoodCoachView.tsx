import React from 'react';
import { 
  Sparkles, 
  CheckCircle2, 
  Flame, 
  Eye, 
  Send, 
  MessageSquare, 
  ArrowRight,
  ShieldCheck,
  Zap,
  TrendingUp,
  Brain,
  Star,
  Mic,
  Moon,
  Sun,
  Utensils
} from 'lucide-react';
import { FoodMoment, CoachChatMessage, DailyCheckIn } from '../types';
import { 
  calculateCoachingMetrics, 
  deriveDailyCoachingGoals 
} from '../utils/coachEngine';
import { analyzeNutritionType } from '../utils/nutritionTypeEngine';
import { evaluateNutritionAlarms, GuardianStatus } from '../utils/interventionEngine';
import { appendCoachMessageLocked, restoreCoachSessionOrDefault } from '../utils/coachSession';
import type { Scope } from '../auth/journalScope';
import { JOURNAL_SCOPE_KEY, MODE_KEY, SESSION_KEY } from '../auth/journalScope';
import { personalContextKey, personalScopeCurrent, withPersonalContext } from '../auth/personalContext';
import { SmartInterventionGuardian } from './SmartInterventionGuardian';
import { CoachFollowUpPills } from './CoachFollowUpPills';
import { askGeminiCoach } from '../apiClient';
import { buildCoachFollowUps } from '../utils/coachFollowUps';
import { useLanguage } from '../i18n';
import { assistantTextForLocale, resolveAssistantLocale } from '../utils/assistantLocale';
import { uiDirection } from '../utils/uiLanguage';
import { getLocalDateKey } from '../utils/dateKey';
import { arabicGeneratedCopy, getMomentCategoryLabel } from '../utils/momentCardCopy';
import { scopeGuardianEvaluationInputs } from '../utils/guardianDemoIsolation';
import { getGuardianEvaluationTime } from '../utils/guardianDemoTime';
import { ARABIC_COACH_SUGGESTIONS, ARABIC_COACH_UNAVAILABLE, getArabicCoachWelcome, getArabicCoachSummary, getArabicCoachFocus, getArabicGoalCopy, formatObservedMealSignals } from '../utils/coachArabicPresentation';

const ENGLISH_COACH_SUGGESTIONS = [
  '📊 What do my notes tell me?',
  '🛡️ What signs does the Coach look for?',
  '🎙️ Start a voice check-in',
  '⚡ How can I avoid an afternoon energy dip?',
] as const;

interface FoodCoachViewProps {
  moments: FoodMoment[];
  checkIns?: DailyCheckIn[];
  onOpenAddModal: () => void;
  onOpenCheckInModal?: () => void;
  onSelectMoment: (moment: FoodMoment) => void;
  onNavigateToTimeline?: () => void;
  onNavigateToTypeAnalysis?: () => void;
  prefillQuestion?: string;
  scope?: Scope;
}

export const FoodCoachView: React.FC<FoodCoachViewProps> = ({
  moments,
  checkIns = [],
  onOpenAddModal,
  onOpenCheckInModal,
  onSelectMoment,
  onNavigateToTimeline,
  onNavigateToTypeAnalysis,
  prefillQuestion,
  scope,
}) => {
  const { language } = useLanguage();
  const coachLocale = resolveAssistantLocale(language);
  const arabicChat = coachLocale === 'ar';
  const coachSuggestions = arabicChat ? ARABIC_COACH_SUGGESTIONS : ENGLISH_COACH_SUGGESTIONS;
  const [localDay, setLocalDay] = React.useState(() => getLocalDateKey());
  // Guardian suggestions depend on the current hour, not only the journal.
  // Refresh the observed clock while the Coach stays open so an afternoon
  // suggestion appears/ends at the right time without a page reload.
  const [guardianNow, setGuardianNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const refreshLocalDay = () => {
      const currentTime = new Date();
      setGuardianNow(currentTime);
      setLocalDay((previous) => {
        const current = getLocalDateKey(currentTime);
        return previous === current ? previous : current;
      });
    };
    // Keep the Coach and Guardian truthful across hour boundaries and local midnight.
    const interval = window.setInterval(refreshLocalDay, 60_000);
    window.addEventListener('focus', refreshLocalDay);
    document.addEventListener('visibilitychange', refreshLocalDay);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshLocalDay);
      document.removeEventListener('visibilitychange', refreshLocalDay);
    };
  }, []);
  const metrics = React.useMemo(() => calculateCoachingMetrics(moments, localDay), [moments, localDay]);
  const nutritionProfile = React.useMemo(() => analyzeNutritionType(moments, checkIns), [moments, checkIns]);
  const arabicFocus = getArabicCoachFocus(metrics.todayMomentsCount > 0);
  const goals = React.useMemo(() => deriveDailyCoachingGoals(moments, localDay), [moments, localDay]);
  const [simulatedScenario, setSimulatedScenario] = React.useState<'sleep' | 'rushed_meal' | 'afternoon_crash' | null>(null);

  // Keep simulated Guardian guidance separate from private observations.
  const demoMoments = React.useMemo<FoodMoment[]>(() => {
    if (simulatedScenario === 'rushed_meal') {
      return [
        {
          id: 'sim-rushed-1',
          title: 'حريرة تناولتها على عجل أمام الشاشة',
          label: 'غداء',
          category: 'lunch' as const,
          date: localDay,
          time: '12:45',
          location: 'على المكتب',
          locationCategory: 'home' as const,
          imageUrl: 'https://images.unsplash.com/photo-1551183053-bf91a1d81141?w=800&auto=format&fit=crop&q=80',
          rating: 3,
          hungerLevel: 4,
          fullnessLevel: 5,
          eatingPace: 'rushed' as const,
          distraction: 'screen' as const,
          energyAfter: 'sluggish' as const,
          notes: 'تناولت الوجبة على عجل.',
          tags: ['تجربة', 'تشتت'],
          createdAt: Date.now(),
        },
      ];
    }
    return [];
  }, [simulatedScenario, localDay]);

  const demoCheckIns = React.useMemo<DailyCheckIn[]>(() => {
    if (simulatedScenario === 'sleep') {
      return [
        {
          id: 'sim-sleep-1',
          date: localDay,
          time: '07:00',
          timeOfDay: 'morning' as const,
          sleep: {
            durationHours: 5.0,
            quality: 2,
            wakeFeeling: 'exhausted' as const,
          },
          wellbeing: {
            energyLevel: 2,
            stressLevel: 4,
            waterGlasses: 1,
            note: 'نوم متقطع خلال الليل.',
          },
          createdAt: Date.now(),
        },
      ];
    }
    if (simulatedScenario === 'afternoon_crash') {
      return [
        {
          id: 'sim-crash-1',
          date: localDay,
          time: '14:30',
          timeOfDay: 'midday' as const,
          wellbeing: {
            energyLevel: 1,
            stressLevel: 3,
            waterGlasses: 2,
            note: 'شعرت بتراجع في الطاقة بعد الظهر.',
          },
          createdAt: Date.now(),
        },
      ];
    }
    return [];
  }, [simulatedScenario, localDay]);

  const guardianInputs = React.useMemo(
    () => scopeGuardianEvaluationInputs(simulatedScenario, moments, checkIns, demoMoments, demoCheckIns),
    [simulatedScenario, moments, checkIns, demoMoments, demoCheckIns],
  );
  const guardianStatus: GuardianStatus = React.useMemo(() => {
    // An afternoon demo should remain useful outside 13:00–17:00, without
    // changing the real user's clock or their own time-sensitive suggestions.
    const evaluationTime = getGuardianEvaluationTime(new Date(guardianNow), simulatedScenario);
    return evaluateNutritionAlarms(
      guardianInputs.moments,
      guardianInputs.checkIns,
      simulatedScenario === null ? nutritionProfile.archetype : 'intuitive_mindful',
      evaluationTime,
      simulatedScenario !== null,
    );
  }, [guardianInputs, nutritionProfile.archetype, simulatedScenario, guardianNow]);

  const handleSimulateAlarm = (scenario: 'sleep' | 'rushed_meal' | 'afternoon_crash' | 'clear') => {
    if (scenario === 'clear') {
      setSimulatedScenario(null);
    } else {
      setSimulatedScenario(scenario);
    }
  };

  const currentHour = new Date().getHours();
  const welcomeMessage = arabicChat ? getArabicCoachWelcome(currentHour)
    : 'I’m your Rhythm coach. What would you like to explore about your meals, sleep or energy today?';
  
  // Never hydrate another owner's chat, or persist a stale component state.
  const defaultMessages:CoachChatMessage[]=[{
    id:'msg-1',sender:'coach',text:welcomeMessage,timestamp:arabicChat?'اليوم':'Today',suggestions:[...coachSuggestions],
  }];
  const [chatMessages,setChatMessages]=React.useState<CoachChatMessage[]>(defaultMessages);
  const [chatReady,setChatReady]=React.useState(false);
  const [chatStorageError,setChatStorageError]=React.useState(false);
  const mounted=React.useRef(false);
  const requestEpoch=React.useRef(0);
  const inFlight=React.useRef(false);
  React.useEffect(()=>{
    mounted.current=true;
    const epoch=++requestEpoch.current;
    const invalidate=()=>{
      if(personalScopeCurrent(scope))return;
      ++requestEpoch.current;inFlight.current=false;
      setChatMessages([]);setInputQuery('');setIsTyping(false);setChatReady(false);
    };
    const storage=(event:StorageEvent)=>{
      if(event.key===JOURNAL_SCOPE_KEY||event.key===MODE_KEY||event.key===SESSION_KEY||event.key===null)invalidate();
      if(scope&&personalScopeCurrent(scope)&&event.key===personalContextKey('coach',scope)){
        const currentEpoch=requestEpoch.current;
        void restoreCoachSessionOrDefault(defaultMessages,scope).catch(()=>{
          if(mounted.current&&requestEpoch.current===currentEpoch&&personalScopeCurrent(scope)){
            ++requestEpoch.current;inFlight.current=false;setChatMessages([]);setChatReady(false);setIsTyping(false);setChatStorageError(true);
          }
        });
      }
    };
    void restoreCoachSessionOrDefault(defaultMessages,scope).then(messages=>{
      if(mounted.current&&requestEpoch.current===epoch&&personalScopeCurrent(scope)){
        setChatMessages(messages);setChatReady(true);setChatStorageError(false);
      }
    }).catch(()=>{
      if(mounted.current&&requestEpoch.current===epoch&&personalScopeCurrent(scope)){setChatMessages([]);setChatReady(false);setChatStorageError(true);}
    });
    window.addEventListener('storage',storage);
    window.addEventListener('focus',invalidate);
    document.addEventListener('visibilitychange',invalidate);
    return()=>{
      mounted.current=false;++requestEpoch.current;inFlight.current=false;
      window.removeEventListener('storage',storage);
      window.removeEventListener('focus',invalidate);
      document.removeEventListener('visibilitychange',invalidate);
    };
  // App is keyed by scope generation; locale changes must not erase a turn.
  },[scope]);
  const [inputQuery, setInputQuery] = React.useState(prefillQuestion ?? '');
  const [isTyping, setIsTyping] = React.useState(false);
  const chatHistoryRef = React.useRef<HTMLDivElement>(null);
  const composerRef = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    if (!prefillQuestion) return;
    const frame = requestAnimationFrame(() => composerRef.current?.scrollIntoView({ block: 'center' }));
    return () => cancelAnimationFrame(frame);
  }, [prefillQuestion]);

  const handleSendMessage = (textToSend?: string) => {
    const query = textToSend || inputQuery.trim();
    if (!query || !chatReady || !personalScopeCurrent(scope) || !mounted.current || inFlight.current) return;

    if ((query === coachSuggestions[2] || query.includes('Sprach-Check-in')) && onOpenCheckInModal) {
      onOpenCheckInModal();
      return;
    }

    if ((query === coachSuggestions[0] || query.includes('Ernährungstyp')) && onNavigateToTypeAnalysis) {
      onNavigateToTypeAnalysis();
      return;
    }

    const userMsg: CoachChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString(coachLocale, { hour: '2-digit', minute: '2-digit', hour12: false }),
    };

    const epoch=++requestEpoch.current;
    inFlight.current=true;
    const guard=()=>mounted.current&&requestEpoch.current===epoch&&personalScopeCurrent(scope);
    setIsTyping(true);
    askGeminiCoach(query,moments,checkIns,nutritionProfile.archetype,coachLocale,scope,guard,userMsg,messages=>{
      if(!guard())return;
      setChatMessages(messages);
      if(!textToSend)setInputQuery('');
    }).then(reply=>withPersonalContext(scope,guard,current=>{
      const coachMsg:CoachChatMessage={
        id:`coach-${Date.now()}`,sender:'coach',text:reply,
        timestamp:new Date().toLocaleTimeString(coachLocale,{hour:'2-digit',minute:'2-digit',hour12:false}),
        suggestions:buildCoachFollowUps(query,reply,coachLocale),
      };
      const messages=appendCoachMessageLocked(current,coachMsg);
      if(guard())setChatMessages(messages);
    })).catch(()=>{
      // Never publish a stale result or pretend a failed durable write saved.
      if(guard()){setChatMessages([]);setChatReady(false);setChatStorageError(true);}
    }).finally(()=>{
      if(guard()){inFlight.current=false;setIsTyping(false);}
    });
  };

  React.useEffect(() => {
    const history = chatHistoryRef.current;
    if (history) history.scrollTop = history.scrollHeight;
  }, [chatMessages, isTyping]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* 1. Daily Check-in & WhatsApp Voice Trigger Card */}
      <section className="bg-gradient-to-r from-emerald-500/10 via-amber-500/10 to-stone-50 rounded-3xl p-5 sm:p-6 border border-emerald-500/30 shadow-xs relative overflow-hidden flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-lg">
          <div className="flex items-center gap-2">
            <span data-testid="coach-voice-badge" className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#216646] text-white flex items-center gap-1 shadow-xs">
              <Mic className="w-3 h-3 stroke-[2.5]" />
              <span>تسجيل صوتي</span>
            </span>
            <span className="text-xs font-semibold text-stone-500">
              {currentHour < 11 ? 'بداية اليوم' : currentHour < 16 ? 'منتصف اليوم' : 'مراجعة المساء'}
            </span>
          </div>
          <h2 className="text-base sm:text-lg font-display font-bold text-stone-900 leading-tight">
            كيف كان يومك حتى الآن؟ سجّل نومك وطعامك وشعورك
          </h2>
          <p className="text-xs text-stone-600">
            أجب عن أسئلة اليوم القصيرة أو تحدّث بحرية عبر الميكروفون.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 w-full sm:w-auto justify-end">
          <button
            onClick={onOpenCheckInModal}
            data-testid="coach-checkin-cta"
            className="flex-1 sm:flex-none min-h-12 px-5 py-3 bg-[#216646] hover:bg-[#174b34] active:scale-95 text-white font-bold text-xs sm:text-sm rounded-2xl shadow-md shadow-emerald-500/25 flex items-center justify-center gap-2 transition-all ring-3 ring-emerald-500/20"
          >
            <Mic className="w-4 h-4 stroke-[2.5]" />
            <span>ابدأ تسجيل يومك</span>
          </button>
        </div>
      </section>

      {/* 2. Smart Intervention Guardian: Greift nur bei messbaren Alarmzeichen ein */}
      <SmartInterventionGuardian
        guardianStatus={guardianStatus}
        userArchetype={nutritionProfile.archetype}
        onSimulateAlarm={handleSimulateAlarm}
        isSimulated={simulatedScenario !== null}
        activeDemoScenario={simulatedScenario}
      />

      {/* 3. Top Welcome Hero & Ernährungstyp Quick Banner */}
      <section className="bg-white rounded-3xl p-5 sm:p-7 border border-stone-200/80 shadow-xs relative overflow-hidden">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
          
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200/60">
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              <span>إيقاع • إرشاد لطيف للجسم والعقل</span>
            </div>
            
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-stone-900 leading-tight">
              وعي. نوم. عافية.
            </h1>
            
            <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
              {getArabicCoachSummary(metrics, metrics.todayMomentsCount > 0)}
            </p>
          </div>

          {/* A discovery invitation, never a label inferred from a person's meals. */}
          {onNavigateToTypeAnalysis && (
            <button
              type="button"
              data-testid="coach-discoveries-link"
              onClick={onNavigateToTypeAnalysis}
              className="w-full md:w-auto min-h-12 rounded-2xl border border-stone-200/80 bg-stone-50 p-4 text-right transition-colors hover:bg-amber-50/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48] flex items-center justify-between md:justify-center gap-4 shrink-0 group"
            >
              <span className="rounded-xl bg-[#526B48] p-3 text-white" aria-hidden="true">
                <Sparkles className="w-6 h-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm sm:text-base font-bold text-stone-900 leading-tight">
                  اكتشف ما يتكرر في يومك
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-stone-600">
                  ملاحظات من يومك، لا أحكام على طعامك
                </span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#526B48] rtl:rotate-180" aria-hidden="true" />
            </button>
          )}

        </div>

        {/* 3 Pillar Micro Highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-6 pt-5 border-t border-stone-100 text-xs">
          <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-stone-50/60">
            <div className="p-2 rounded-lg bg-amber-100 text-amber-800">
              <Eye className="w-4 h-4" />
            </div>
            <div>
              <span data-testid="coach-screen-free-metric" className="font-semibold text-stone-800 block">
                {metrics.screenFreeObservations > 0
                  ? `وجبات دون شاشات: ${metrics.screenFreeRatio}%`
                  : 'لا توجد ملاحظات عن الشاشات بعد'}
              </span>
              <span className="text-stone-500 text-[11px]">تناول الطعام بوعي</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-stone-50/60">
            <div className="p-2 rounded-lg bg-emerald-100 text-emerald-800">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <span className="font-semibold text-stone-800 block">طاقة أكثر استقرارًا</span>
              <span className="text-stone-500 text-[11px]">راقب طاقتك بعد الوجبات</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-stone-50/60">
            <div className="p-2 rounded-lg bg-indigo-100 text-indigo-800">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <span className="font-semibold text-stone-800 block">{moments.length + checkIns.length} ملاحظات</span>
              <span className="text-stone-500 text-[11px]">نتعلم من يومك تدريجيًا</span>
            </div>
          </div>
        </div>
      </section>

      {/* Grid: Daily Focus & Habit Goals */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        
        {/* Card 1: Today's Coaching Focus */}
        <section className="bg-white rounded-3xl p-5 sm:p-6 border border-stone-200/80 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-amber-600 flex items-center gap-1.5">
                <Brain className="w-4 h-4" />
                <span>نصيحة اليوم</span>
              </span>
              <span className="text-[11px] font-medium text-stone-400">خطوة صغيرة كل يوم</span>
            </div>

            <h3 className="font-display font-bold text-lg text-stone-900">
              {arabicFocus.title}
            </h3>

            <p className="text-xs sm:text-sm text-stone-600 leading-relaxed bg-amber-50/50 p-3.5 rounded-2xl border border-amber-200/60">
              💡 <strong className="text-stone-900">نصيحة عملية:</strong> {arabicFocus.tip}
            </p>

            <div className="space-y-2 text-xs text-stone-600">
              <span className="font-semibold text-stone-800 block">ثلاث عادات بسيطة للأكل بوعي:</span>
              <ul className="space-y-1.5 list-disc pl-4 text-stone-600">
                <li><strong className="text-stone-800">قبل أول لقمة:</strong> لاحظ مستوى جوعك من ١ إلى ٥.</li>
                <li><strong className="text-stone-800">أثناء الأكل:</strong> تمهّل واستمتع بالطعم والقوام.</li>
                <li><strong className="text-stone-800">عند الشبع:</strong> توقّف عندما تشعر بالراحة.</li>
              </ul>
            </div>
          </div>

          <button
            onClick={onOpenAddModal}
            className="w-full py-2.5 px-4 bg-amber-500 hover:bg-amber-600 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2"
          >
            <span>سجّل وجبتك التالية</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>

        {/* Card 2: Interactive Coaching Goals (Habits) */}
        <section data-testid="coach-goals-section" className="bg-white rounded-3xl p-5 sm:p-6 border border-stone-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-stone-100 pb-3">
            <div>
              <span className="text-xs font-semibold text-amber-600 block">عاداتك اليومية</span>
              <h3 className="font-display font-bold text-base sm:text-lg text-stone-900">
                أهداف اليوم
              </h3>
            </div>
            <span data-testid="coach-goals-summary" aria-live="polite" className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200/60">
              {goals.filter((g) => g.completed).length} / {goals.length} مكتملة
            </span>
          </div>

          <div className="space-y-2.5">
            {goals.map((goal) => (
              <div
                key={goal.id}
                data-testid={`coach-goal-${goal.id}`}
                className={`p-3 rounded-2xl border flex items-start gap-3 ${
                  goal.completed
                    ? 'bg-emerald-50/50 border-emerald-200/70 text-stone-900'
                    : 'bg-stone-50 border-stone-200/80 hover:bg-stone-100/80 text-stone-800'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`mt-0.5 p-1 rounded-lg ${goal.completed ? 'bg-emerald-500 text-white' : 'border border-stone-300 text-stone-500'}`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                </span>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-semibold ${goal.completed ? 'line-through text-stone-500' : 'text-stone-900'}`}>
                      {getArabicGoalCopy(goal).title}
                    </span>
                    <span className="text-[11px] font-medium text-stone-500 shrink-0">
                      {goal.current}/{goal.target} {getArabicGoalCopy(goal).unit}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-500 mt-0.5 line-clamp-1">
                    {getArabicGoalCopy(goal).description}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <p data-testid="coach-goals-note" className="text-xs text-stone-600 text-center leading-relaxed">
            {metrics.todayMomentsCount === 0
              ? 'لا توجد وجبات مسجلة اليوم بعد. ابدأ عندما يناسبك، دون أي ضغط.'
              : 'يُحتسب التقدّم من وجباتك المسجّلة اليوم فقط، ولا حاجة لإكمال كل هدف.'}
          </p>
        </section>

      </div>

      {/* Interactive coach chat section */}
      <section className="bg-white rounded-3xl p-5 sm:p-6 border border-stone-200/80 shadow-xs space-y-4">
        
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-amber-500 text-white flex items-center justify-center font-bold text-xs shadow-xs">
              إ
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display font-bold text-base text-stone-900">
                  {arabicChat ? 'اسأل المرشد' : 'Ask the Coach'}
                </h3>
                <span className="w-2 h-2 rounded-full bg-emerald-500" title={arabicChat ? "متاح للمساعدة" : "Available to help"} />
              </div>
              <p className="text-[11px] text-stone-500">
                {arabicChat ? 'اسأل عن وجباتك وعاداتك الغذائية واحصل على إرشاد يناسبك' : 'Ask about your meals and eating habits.'}
              </p>
            </div>
          </div>

          <span className="hidden sm:inline-block text-xs font-medium text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200/60">
            {arabicChat ? 'مساعد ذكي' : 'AI assistant'}
          </span>
        </div>

        {/* Chat History Box */}
        <div ref={chatHistoryRef} className="bg-stone-50 rounded-2xl p-4 max-h-80 overflow-y-auto space-y-3.5 border border-stone-200/60 no-scrollbar">
          {(personalScopeCurrent(scope)?chatMessages:defaultMessages).map((msg) => {
            const isCoach = msg.sender === 'coach';
            const previousUnavailable = arabicChat ? 'هذه الرسالة السابقة غير متاحة بالعربية.' : 'This previous reply is unavailable in English.';
            const chatText = !isCoach ? msg.text : msg.id === 'msg-1'
              ? welcomeMessage
              : assistantTextForLocale(msg.text, coachLocale) ?? previousUnavailable;
            const suggestions = (Array.isArray(msg.suggestions) ? msg.suggestions : []).filter(suggestion =>
              Boolean(assistantTextForLocale(suggestion, coachLocale)),
            );
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isCoach ? 'items-start' : 'items-end'} space-y-1.5`}
              >
                <div
                  className={`max-w-[85%] sm:max-w-[75%] rounded-2xl p-3.5 text-xs sm:text-sm leading-relaxed ${
                    isCoach
                      ? 'bg-white border border-stone-200/80 text-stone-800 shadow-2xs'
                      : 'bg-amber-500 text-white shadow-xs'
                  }`}
                >
                  <p data-testid={isCoach ? 'coach-chat-coach-message' : 'coach-chat-user-message'} dir={isCoach ? uiDirection(coachLocale) : 'auto'} className="whitespace-pre-line">{chatText}</p>
                </div>

                <span className="text-[10px] text-stone-400 px-1">
                  {msg.id === 'msg-1' ? (arabicChat ? 'اليوم' : 'Today') :
                    (arabicChat ? arabicGeneratedCopy(msg.timestamp) : undefined) ??
                    (/^[\p{Number}:\s]+$/u.test(msg.timestamp) ? msg.timestamp : null)}
                </span>

                {/* Suggestions Pills if provided */}
                {isCoach && (msg.id === 'msg-1' ? (
                  <div className="flex flex-wrap gap-1.5 pt-1 max-w-full">
                    {coachSuggestions.map(suggestion => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => handleSendMessage(suggestion)}
                        className="text-left px-2.5 py-1.5 rounded-xl bg-white hover:bg-amber-50 border border-stone-200 hover:border-amber-300 text-stone-700 text-xs font-medium transition-colors shadow-2xs"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                ) : (
                  <CoachFollowUpPills suggestions={suggestions} onPrefill={setInputQuery} />
                ))}
              </div>
            );
          })}

          {isTyping && (
            <div className="flex items-center gap-1.5 text-xs text-stone-500 p-2 bg-white rounded-2xl border border-stone-200/80 w-fit">
              <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-bounce" />
              <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-bounce [animation-delay:0.2s]" />
              <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-bounce [animation-delay:0.4s]" />
              <span className="ml-1 text-[11px]">{arabicChat ? 'المرشد يكتب...' : 'The Coach is writing…'}</span>
            </div>
          )}
        </div>

        {chatStorageError&&<p role="alert" className="text-xs text-stone-600">{arabicChat?'تعذر فتح المحادثة أو حفظها بأمان. أعد فتح المرشد أو تحميل الصفحة للمحاولة مجدداً.':'Could not safely open or save this conversation. Reopen the Coach or reload to try again.'}</p>}
        {/* Input Bar */}
        <div className="flex gap-2 pt-1">
          <input
            ref={composerRef}
            data-testid="cary-chat-composer"
            dir="auto"
            type="text"
            value={personalScopeCurrent(scope)?inputQuery:''}
            disabled={!chatReady||!personalScopeCurrent(scope)}
            onChange={(e) => setInputQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSendMessage();
              }
            }}
            placeholder={arabicChat ? "اسأل عن وجباتك أو طاقتك أو عاداتك الغذائية..." : "Ask about your meals, energy or eating habits…"}
            className="min-w-0 flex-1 px-4 py-2.5 text-xs sm:text-sm bg-stone-50 border border-stone-200 text-stone-900 rounded-xl focus:border-amber-500 focus:bg-white focus:outline-hidden"
          />
          <button
            type="button"
            aria-label={arabicChat ? "إرسال السؤال" : "Send question"}
            disabled={!chatReady||isTyping||!personalScopeCurrent(scope)}
            onClick={() => handleSendMessage()}
            className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 active:scale-95 text-white rounded-xl font-semibold text-xs flex items-center gap-1.5 shadow-xs transition-all"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">{arabicChat ? 'إرسال' : 'Send'}</span>
          </button>
        </div>

      </section>

      {/* Recent Logged Moments Coach Evaluation */}
      <section className="bg-white rounded-3xl p-5 sm:p-6 border border-stone-200/80 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <div>
            <span className="text-xs font-semibold text-amber-600 block">ملاحظات الوجبات</span>
            <h3 className="font-display font-bold text-base sm:text-lg text-stone-900">
              آخر الملاحظات
            </h3>
          </div>
          <button
            onClick={onNavigateToTimeline}
            className="text-xs font-semibold text-amber-600 hover:text-amber-700 flex items-center gap-1"
          >
            <span>عرض الكل</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {moments.slice(0, 4).map((moment) => {
            const badge = arabicGeneratedCopy(moment.coachFeedback?.badge);
            const detail = arabicGeneratedCopy(moment.coachFeedback?.message);
            return (
              <button
                type="button"
                key={moment.id}
                data-testid={`coach-recent-meal-${moment.id}`}
                onClick={() => onSelectMoment(moment)}
                className="text-start p-3.5 rounded-2xl bg-stone-50 hover:bg-amber-50/30 border border-stone-200/80 hover:border-amber-300 transition-all cursor-pointer flex gap-3 group focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#526B48]"
              >
                <img
                  src={moment.imageUrl}
                  alt=""
                  className="w-16 h-16 rounded-xl object-cover shrink-0 border border-stone-200"
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-md bg-white border border-stone-200 text-stone-700">
                      {getMomentCategoryLabel(moment.category, 'ar')}
                    </span>
                    {badge && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                        {badge}
                      </span>
                    )}
                  </div>
                  <h4 className="font-semibold text-xs sm:text-sm text-stone-900 truncate group-hover:text-amber-600 transition-colors">
                    {moment.title}
                  </h4>
                  <p data-testid={`coach-recent-signals-${moment.id}`} className="text-[11px] text-stone-600" dir="rtl">
                    {formatObservedMealSignals(moment)}
                  </p>
                  {detail && (
                    <p className="text-[11px] text-stone-600 line-clamp-2 leading-relaxed" dir="rtl">
                      💬 {detail}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

    </div>
  );
};
