export type MomentCategory =
  | 'breakfast'
  | 'lunch'
  | 'dinner'
  | 'snack'
  | 'dessert'
  | 'coffee'
  | 'drinks'
  | 'travel'
  | 'meal';

export interface MomentLabelDefinition {
  key: MomentCategory;
  label: string;
  labelEn: string;
  icon: string;
  color: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  defaultTimeRange: string;
}

export type FoodMood = 'energized' | 'satisfied' | 'light' | 'indulgent' | 'comfort' | 'joyful';

export interface MoodDefinition {
  key: FoodMood;
  label: string;
  emoji: string;
  description: string;
}

export type EatingPace = 'slow' | 'moderate' | 'rushed';
export type DistractionLevel = 'mindful' | 'screen' | 'work' | 'social';
export type EnergyLevelAfter = 'energized' | 'neutral' | 'sluggish' | 'heavy';

export interface CoachFeedback {
  title: string;
  message: string;
  type: 'praise' | 'tip' | 'insight' | 'warning';
  badge: string;
  habitScore?: number;
}

/** Identifies what the guest picked, not what a picture analysis guessed. */
export type MealFullness = 'not-full' | 'comfortably-full' | 'very-full';
export type MealSelection = { kind: 'catalog'; id: string } | { kind: 'unlisted' } | { kind: 'own-photo' };

export interface FoodMoment {
  id: string;
  title: string;
  mealSelection?: MealSelection;
  mealFullness?: MealFullness;
  label: string;
  category: MomentCategory;
  date: string;
  time: string;
  location: string;
  /** Present only when there is a recorded location category. */
  locationCategory?: 'home' | 'away' | 'restaurant' | 'cafe' | 'travel' | 'takeaway';
  imageUrl: string;
  rating?: number;
  /** Only an explicitly reported feeling; an unreported mood stays absent. */
  mood?: FoodMood;
  hungerLevel?: number;
  fullnessLevel?: number;
  eatingPace?: EatingPace;
  distraction?: DistractionLevel;
  energyAfter?: EnergyLevelAfter;
  coachFeedback?: CoachFeedback;
  notes?: string;
  tags: string[];
  isFavorite?: boolean;
  nutrition?: { calories?: number; protein?: number; carbs?: number; fat?: number; };
  price?: string;
  companions?: string;
  createdAt: number;
}

export type ActiveTab = 'today' | 'profile' | 'coach' | 'type_analysis' | 'timeline' | 'calendar' | 'stats' | 'favorites';
export type TimeOfDayPhase = 'morning' | 'midday' | 'evening';
export type VoiceExplicitField =
  | 'sleep.durationHours' | 'sleep.quality' | 'sleep.wakeFeeling' | 'sleep.wakeCount' | 'sleep.awakeMinutes'
  | 'wellbeing.energyLevel' | 'wellbeing.mood' | 'wellbeing.stressLevel' | 'wellbeing.waterGlasses';

export type VisualObservationField = 'sleep.durationHours' | 'sleep.wakeFeeling' | 'wellbeing.energyLevel';

export type JourneyObservation =
  | { moment: 'morning-focus'; answer: 'focused' | 'energy-dropping' | 'distracted' | 'pressured'; recordedAt: number }
  | { moment: 'afternoon'; answer: 'pause' | 'want-snack' | 'want-coffee' | 'continuing'; recordedAt: number }
  | { moment: 'homecoming'; answer: 'relaxed' | 'hungry' | 'exhausted' | 'pressured'; recordedAt: number }
  | { moment: 'evening-routine'; answer: 'unwind' | 'phone' | 'series' | 'ate-snack'; recordedAt: number }
  | { moment: 'day-end'; answer: 'satisfied' | 'okay' | 'mind-active' | 'exhausted'; recordedAt: number };

export interface DailyCheckIn {
  id: string;
  date: string;
  time: string;
  timeOfDay: TimeOfDayPhase;
  sleep?: {
    durationHours?: number;
    quality?: number;
    bedtime?: string;
    wakeTime?: string;
    wakeCount?: number;
    awakeMinutes?: number;
    wakeFeeling?: 'refreshed' | 'normal' | 'tired' | 'exhausted';
  };
  food?: {
    mealTitle: string;
    category: MomentCategory;
    hungerBefore?: number;
    fullnessAfter?: number;
    eatingPace?: EatingPace;
    distraction?: DistractionLevel;
  };
  wellbeing: {
    energyLevel?: number;
    mood?: FoodMood;
    stressLevel?: number;
    waterGlasses?: number;
    note?: string;
    voiceTranscription?: string;
  };
  coachSummary?: string;
  /** Fields the latest voice transcript explicitly stated; never inferred defaults. */
  voiceExplicitFields?: VoiceExplicitField[];
  /** Per-answer timestamps on scoped visual check-ins, so a changed answer never retimes another. */
  visualObservedAt?: Partial<Record<VisualObservationField, number>>;
  /** Explicit optional scoped journey answer; distinct from wellbeing and meals. */
  journeyObservation?: JourneyObservation;
  createdAt: number;
}

export type NutritionArchetype =
  | 'intuitive_mindful'
  | 'protein_performer'
  | 'stress_craver'
  | 'circadian_rhythm'
  | 'carb_sensitive'
  | 'intermittent_balancer';

export interface NutritionTypeProfile {
  id: string;
  archetype: NutritionArchetype;
  typeName: string;
  subtitle: string;
  badge: string;
  confidenceScore: number;
  unlocked: boolean;
  dataPointsNeeded: number;
  dataPointsCurrent: number;
  description: string;
  traits: { name: string; score: number; max: number; label: string; color: string; }[];
  dos: string[];
  donts: string[];
  recommendedFocus: string;
  sleepNutritionCorrelation: string;
  optimalMealTiming: string;
}

export interface CoachingGoal {
  id: string;
  title: string;
  description: string;
  current: number;
  target: number;
  unit: string;
  category: 'mindful' | 'nutrition' | 'habits';
  completed: boolean;
  icon: string;
}

export interface CoachChatMessage {
  id: string;
  sender: 'user' | 'coach';
  text: string;
  timestamp: string;
  suggestions?: string[];
}

export interface FilterState {
  searchQuery: string;
  selectedCategory: MomentCategory | 'all';
  selectedDateRange: 'all' | 'today' | 'this_week' | 'this_month';
  selectedMood: FoodMood | 'all';
  onlyFavorites: boolean;
  minRating: number;
  selectedTag: string | 'all';
}
