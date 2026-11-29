import React from "react";
import {
  Activity,
  CalendarDays,
  Home,
  MessageSquare,
  Plus,
  Sprout,
} from "lucide-react";
import { ActiveTab } from "../types";
import { useLanguage } from "../i18n";
import { LanguageChoice, PersonalDataExportButton } from "./LanguagePicker";
interface HeaderProps {
  selectionOnly?: boolean;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onOpenAddModal: () => void;
}
export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  onOpenAddModal,
  selectionOnly,
}) => {
  const { language, t } = useLanguage();
  const ar = language === "ar";
  return (
    <header data-testid="rhythm-navigation-shell" className="rhythm-navigation hidden md:block sticky top-0 z-30 bg-[#FFFCF6]/95 backdrop-blur-xl border-b border-[#E7DDCD] shadow-[0_8px_30px_rgba(50,61,47,.035)]">
      <a className="rhythm-skip-link" href="#rhythm-main">
        {ar ? "انتقل إلى المحتوى الرئيسي" : "Skip to main content"}
      </a>
      <div className="rhythm-navigation-body max-w-[1280px] mx-auto px-2 lg:px-6 xl:px-10 min-h-20 py-1 flex items-center justify-between gap-2 xl:gap-6">
        <button
          type="button"
          onClick={() => setActiveTab("today")}
          className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#315F4F] rhythm-navigation-brand flex shrink-0 items-center gap-3 font-display font-black text-2xl tracking-tight text-[#2D3B31]"
        >
          <span className="w-11 h-11 rounded-2xl bg-[#315F4F] text-white grid place-items-center shadow-[0_8px_20px_rgba(49,95,79,.18)]">
            <Sprout className="w-4 h-4" />
          </span>
          <span>{ar ? "إيقاع" : "Rhythm"}</span>
        </button>
        <nav
          className="flex items-center gap-1 bg-[#F2EDE3] rounded-2xl p-1.5 border border-[#E8DECF]"
          aria-label={t("mainNav")}
        >
          <button
            type="button"
            onClick={() => setActiveTab("today")}
            aria-current={activeTab === "today" ? "page" : undefined}
            className={`focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A15E3D] rounded-xl px-2 xl:px-4 py-3 text-sm font-bold flex gap-2 items-center transition-colors ${activeTab === "today" ? "bg-[#315F4F] text-white shadow-sm" : "text-[#706F68]"}`}
          >
            <Home className="w-3.5 h-3.5" />
            {t("today")}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("timeline")}
            aria-current={activeTab === "timeline" ? "page" : undefined}
            className={`focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A15E3D] rounded-xl px-2 xl:px-4 py-3 text-sm font-bold flex gap-2 items-center transition-colors ${activeTab === "timeline" ? "bg-[#315F4F] text-white shadow-sm" : "text-[#706F68]"}`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            {t("entries")}
          </button>
          <button
            data-testid="desktop-capture-button"
            type="button"
            onClick={onOpenAddModal}
            className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315F4F] rounded-xl px-2 xl:px-4 py-3 text-sm font-bold flex gap-2 items-center transition-colors bg-[#A15E3D] text-white shadow-[0_5px_14px_rgba(161,94,61,.16)] hover:bg-[#87492D]"
          >
            <Plus className="w-3.5 h-3.5" />
            {t("add")}
          </button>
          {!selectionOnly && <>
          <button
            type="button"
            onClick={() => setActiveTab("coach")}
            aria-current={activeTab === "coach" ? "page" : undefined}
            data-testid="desktop-coach-nav"
            className={`focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A15E3D] rounded-xl px-2 xl:px-4 py-3 text-sm font-bold flex gap-2 items-center transition-colors ${activeTab === "coach" ? "bg-[#315F4F] text-white shadow-sm" : "text-[#706F68]"}`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            {t("navCoach")}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("type_analysis")}
            aria-current={activeTab === "type_analysis" ? "page" : undefined}
            className={`focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A15E3D] rounded-xl px-2 xl:px-4 py-3 text-sm font-bold flex gap-2 items-center transition-colors ${activeTab === "type_analysis" ? "bg-[#315F4F] text-white shadow-sm" : "text-[#706F68]"}`}
          >
            <Activity className="w-3.5 h-3.5" />
            {t("patterns")}
          </button>
          </>}
        </nav>
        <div className="rhythm-navigation-utilities flex shrink-0 flex-wrap items-center gap-2">
          <LanguageChoice />
          <PersonalDataExportButton
            surface="header"
            compact
            className="rounded-full bg-white/90 border border-[#E2D8CA] px-3.5 py-2 text-xs font-black text-[#4B584C] shadow-sm inline-flex items-center gap-1.5"
            iconClassName="w-3.5 h-3.5"
          />
        </div>
      </div>
    </header>
  );
};
