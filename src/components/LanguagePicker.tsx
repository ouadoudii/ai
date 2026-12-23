import React from "react";
import { Download } from "lucide-react";
import type { DailyCheckIn, FoodMoment } from "../types";
import { downloadPersonalDataExport } from "../utils/personalDataExport";
import { useLanguage } from "../i18n";
import { trackUx } from "../utils/uxAnalytics";

interface Props {
  surface: "header" | "bottom_nav";
  className?: string;
  iconClassName?: string;
  compact?: boolean;
  trackAnalytics?: boolean;
}

const readArray = <T,>(key: string, legacyKey: string): T[] => {
  try {
    const raw = localStorage.getItem(key) || localStorage.getItem(legacyKey);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const PersonalDataExportButton: React.FC<Props> = ({
  surface,
  className = "",
  iconClassName = "h-4 w-4",
  compact = false,
  trackAnalytics = true,
}) => {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const exportData = () => {
    const moments = readArray<FoodMoment>(
      "nimmapp_moments_v1",
      "food_journey_moments_v1",
    );
    const checkIns = readArray<DailyCheckIn>(
      "nimmapp_checkins_v1",
      "getyourcoach_checkins_v1",
    );
    downloadPersonalDataExport(moments, checkIns);
    if (trackAnalytics) trackUx({
      eventName: "personal_data_exported",
      surface,
      language,
      metadata: { moments: moments.length, checkins: checkIns.length },
    });
  };
  return (
    <button
      type="button"
      data-testid="personal-data-export"
      aria-label={ar ? "تصدير بياناتي" : "Export my data"}
      onClick={exportData}
      className={className}
    >
      <Download className={iconClassName} aria-hidden="true" />
      <span>{ar ? (compact ? "بياناتي" : "تصدير بياناتي") : (compact ? "My data" : "Export my data")}</span>
    </button>
  );
};

export const LanguageChoice: React.FC = () => {
  const { language, setLanguage, t } = useLanguage();
  return (
    <div role="group" aria-label={t('chooseLanguage')} data-testid="ui-language-choice" className="inline-flex items-center gap-1 rounded-full border border-[#D8CFBE] bg-[#FFFCF6] p-1">
      {(['ar', 'en'] as const).map(locale => (
        <button key={locale} type="button" lang={locale} aria-pressed={language === locale}
          className="min-h-10 shrink-0 rounded-full px-3 text-xs font-bold text-[#34453C] aria-pressed:bg-[#344F40] aria-pressed:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315F4F]"
          onClick={() => setLanguage(locale)}>
          {locale === 'ar' ? 'العربية' : 'English'}
        </button>
      ))}
    </div>
  );
};
