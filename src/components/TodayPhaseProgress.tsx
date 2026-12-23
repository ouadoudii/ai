import { Check } from 'lucide-react';
import type { AppLanguage } from '../i18n';

const phases = ['morning', 'midday', 'evening'] as const;
const arabicCount = new Intl.NumberFormat('ar', { numberingSystem: 'arab' });
const copy = {
  en: {
    label: 'Daily check-ins', count: (n: number) => `${n} of 3 check-ins`,
    names: ['Morning', 'Midday', 'Evening'], done: 'completed', pending: 'not completed',
  },
  ar: {
    label: 'تسجيلات اليوم', count: (n: number) => `${arabicCount.format(n)} من ٣ تسجيلات`,
    names: ['الصباح', 'منتصف اليوم', 'المساء'], done: 'تم التسجيل', pending: 'لم يتم التسجيل بعد',
  },
  de: {
    label: 'Tages-Check-ins', count: (n: number) => `${n} von 3 Check-ins`,
    names: ['Morgen', 'Mittag', 'Abend'], done: 'erfasst', pending: 'noch nicht erfasst',
  },
  fr: {
    label: 'Bilans du jour', count: (n: number) => `${n} bilans sur 3`,
    names: ['Matin', 'Midi', 'Soir'], done: 'enregistré', pending: 'pas encore enregistré',
  },
} satisfies Record<AppLanguage, {
  label: string; count: (n: number) => string; names: readonly [string, string, string];
  done: string; pending: string;
}>;

export function TodayPhaseProgress({
  completed, language,
}: { completed: ReadonlySet<unknown>; language: AppLanguage }) {
  const words = copy[language];
  const count = phases.filter(phase => completed.has(phase)).length;

  return (
    <div data-testid="today-phase-progress"
      className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-[#EAD8B9] bg-[#FFF9ED] px-2.5 py-1.5 text-xs font-bold text-[#664522]">
      <span role="status">{words.count(count)}</span>
      <ol role="list" aria-label={words.label} className="flex shrink-0 items-center gap-1.5">
        {phases.map((phase, index) => {
          const done = completed.has(phase);
          return (
            <li key={phase} data-phase={phase} data-completed={done ? 'true' : 'false'}>
              <span className="sr-only">{words.names[index]}: {done ? words.done : words.pending}</span>
              <span aria-hidden="true" className={`grid h-5 w-5 place-items-center rounded-full border ${done
                ? 'border-[#526B48] bg-[#526B48] text-white'
                : 'border-dashed border-[#937354]'}`}>
                {done && <Check className="h-3.5 w-3.5" strokeWidth={2.5}/>}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
