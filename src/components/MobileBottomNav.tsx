import React from "react";
import { Activity, BookOpen, CalendarDays, MessageSquare, Plus } from "lucide-react";
import { ActiveTab } from "../types";
import { useLanguage, type AppLanguage } from "../i18n";
import { trackUx } from "../utils/uxAnalytics";
import { PersonalDataExportButton } from "./LanguagePicker";
interface MobileBottomNavProps {
  selectionOnly?: boolean;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onCapture: () => void;
  favoriteCount: number;
}
const navCopy: Record<AppLanguage, { discoveries: string; moments: string }> = {
  en: { discoveries: "Discoveries", moments: "My moments" },
  de: { discoveries: "Entdeckungen", moments: "Meine Momente" },
  fr: { discoveries: "Découvertes", moments: "Mes moments" },
  ar: { discoveries: "اكتشافاتك", moments: "لحظاتي" },
};
export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  setActiveTab,
  onCapture,
  selectionOnly,
}) => {
  const { language, t } = useLanguage();
  const item =
    "min-h-[58px] rounded-[18px] flex flex-col items-center justify-center gap-1 text-[9px] font-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315F4F]";
  const nav = (tab: ActiveTab, route: string) => {
    if (!selectionOnly) trackUx({
      eventName: "nav_tapped",
      surface: "bottom_nav",
      language,
      metadata: { route },
    });
    setActiveTab(tab);
  };
  const add = () => {
    if (!selectionOnly) trackUx({
      eventName: "add_tapped",
      surface: "bottom_nav",
      language,
      metadata: { source: "bottom_nav" },
    });
    onCapture();
  };
  const copy = navCopy[language];
  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 px-3 pt-3 pb-[max(.65rem,env(safe-area-inset-bottom))] md:hidden bg-gradient-to-t from-[#F7F3EC] via-[#F7F3EC]/96 to-transparent"
      aria-label={t("mainNav")}
    >
      <div className={`max-w-lg mx-auto grid ${selectionOnly ? "grid-cols-4" : "grid-cols-6"} items-end rounded-[28px] bg-[#FFFDF9] px-2 pt-2 pb-1.5 shadow-[0_10px_32px_rgba(48,38,28,.16)] border border-[#E8DED0]`}>
        {!selectionOnly &&
          <button
          type="button"
          onClick={() => nav("type_analysis", "discoveries")}
          aria-current={activeTab === "type_analysis" ? "page" : undefined}
          className={`${item} ${activeTab === "type_analysis" ? "text-[#506B48]" : "text-[#858078]"}`}
        >
          <Activity className="w-5 h-5" />
          <span>{copy.discoveries}</span>
        </button>}

        <button
          type="button"
          onClick={() => nav("timeline", "moments")}
          aria-current={activeTab === "timeline" ? "page" : undefined}
          className={`${item} ${activeTab === "timeline" ? "text-[#506B48]" : "text-[#858078]"}`}
          data-testid="mobile-moments-nav"
        >
          <BookOpen className="w-5 h-5" />
          <span>{copy.moments}</span>
        </button>
        <button
          type="button"
          onClick={add}
          className="relative -mt-6 mx-auto w-[64px] h-[64px] rounded-full bg-[#526B48] text-white flex items-center justify-center shadow-[0_14px_30px_rgba(82,107,72,.34)] border-[5px] border-[#FFFDF9]"
          aria-label={t("add")}
          data-testid="primary-capture-button"
        >
          <Plus className="w-8 h-8" />
        </button>
        <button
          type="button"
          onClick={() => nav("today", "today")}
          aria-current={activeTab === "today" ? "page" : undefined}
          className={`${item} ${activeTab === "today" ? "text-[#506B48]" : "text-[#858078]"}`}
        >
          <CalendarDays className="w-5 h-5" />
          <span>{t("today")}</span>
        </button>
        {!selectionOnly &&
          <button
          type="button"
          onClick={() => nav("coach", "coach")}
          aria-current={activeTab === "coach" ? "page" : undefined}
          className={`${item} ${activeTab === "coach" ? "text-[#506B48]" : "text-[#858078]"}`}
          data-testid="mobile-bottom-coach-nav"
        >
          <MessageSquare className="w-5 h-5" aria-hidden="true" />
          <span>{t("navCoach")}</span>
        </button>}

        <PersonalDataExportButton
          surface="bottom_nav"
          compact
          className={`${item} text-[#858078]`}
          iconClassName="w-5 h-5"
        />
      </div>
    </nav>
  );
};
