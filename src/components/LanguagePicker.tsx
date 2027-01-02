import React from "react";
import { Download } from "lucide-react";
import { JournalConflict, readJournal, scopedJournal, type Scope } from "../auth/journalScope";
import { downloadPersonalDataExport } from "../utils/personalDataExport";
import { useLanguage } from "../i18n";
import { trackUx } from "../utils/uxAnalytics";

interface Props {
  surface: "header" | "bottom_nav";
  scope?: Scope;
  className?: string;
  iconClassName?: string;
  compact?: boolean;
  trackAnalytics?: boolean;
  canExport?: () => boolean;
}

export const PersonalDataExportButton: React.FC<Props> = ({
  surface,
  scope,
  className = "",
  iconClassName = "h-4 w-4",
  compact = false,
  trackAnalytics = true,
  canExport,
}) => {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const [exportError, setExportError] = React.useState(false);
  const exportData = async () => {
    try {
      if (canExport && !canExport()) throw new JournalConflict();
      await scopedJournal(scope, () => {
    if (canExport && !canExport()) throw new JournalConflict();
    const { moments, checkIns } = readJournal();
    if (canExport && !canExport()) throw new JournalConflict();
    downloadPersonalDataExport(moments, checkIns);
    if (trackAnalytics) trackUx({
      eventName: "personal_data_exported",
      surface,
      language,
      metadata: { moments: moments.length, checkins: checkIns.length },
    });
    });
    setExportError(false);
    } catch { setExportError(true); }
  };
  return (
    <>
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
    {exportError && <span role="alert" className="text-xs text-amber-900">{ar ? "تغيّر السجل. أعد تحميل الصفحة قبل التصدير." : "Journal changed. Reload before exporting."}</span>}
    </>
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
