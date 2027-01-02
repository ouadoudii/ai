import React from "react";
import type { Scope } from "../auth/journalScope";
import { Activity, BookOpen, CalendarDays, Home, MessageSquare, Plus, UserRound } from "lucide-react";
import { ActiveTab } from "../types";
import { useLanguage, type AppLanguage } from "../i18n";
import { trackUx } from "../utils/uxAnalytics";
import { PersonalDataExportButton } from "./LanguagePicker";
interface MobileBottomNavProps {
  scope?: Scope;
  selectionOnly?: boolean;
  accountAccess?: () => boolean;
  onAccountNavigate?: (tab: ActiveTab) => void;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onCapture: () => void;
  favoriteCount: number;
  onGuestNavigate?: (tab: ActiveTab) => void;
}
const navCopy: Record<AppLanguage, { discoveries: string; moments: string }> = {
  en: { discoveries: "Discoveries", moments: "My moments" },
  de: { discoveries: "Entdeckungen", moments: "Meine Momente" },
  fr: { discoveries: "Découvertes", moments: "Mes moments" },
  ar: { discoveries: "اكتشافاتك", moments: "لحظاتي" },
};
export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  scope,
  activeTab,
  setActiveTab,
  onCapture,
  selectionOnly,
  onGuestNavigate,
  accountAccess,
  onAccountNavigate,
}) => {
  const { language, t } = useLanguage();
  const focusRing =
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315F4F]";
  const item =
    `min-h-[58px] min-w-0 rounded-[18px] flex flex-col items-center justify-center gap-1 text-center text-[9px] font-black text-[#71695F] ${focusRing}`;
  const destination = `${item} group aria-[current=page]:text-[#365537]`;
  const iconChip =
    "flex h-7 w-9 max-w-full items-center justify-center rounded-full border border-transparent group-aria-[current=page]:border-[#D1A76B] group-aria-[current=page]:bg-[#F5DFB7]";
  const icon = "h-5 w-5 group-aria-[current=page]:[stroke-width:2.75]";
  const nav = (tab: ActiveTab, route: string, navigate?: (tab: ActiveTab) => void) => {
    if (!selectionOnly) trackUx({
      eventName: "nav_tapped",
      surface: "bottom_nav",
      language,
      metadata: { route },
    });
    (navigate ?? (selectionOnly && onGuestNavigate ? onGuestNavigate : setActiveTab))(tab);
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
  // The account dock has only destinations. The utilities live in the
  // account header, so none compete with the five journal routes.
  if (accountAccess || onAccountNavigate) {
    if (!accountAccess || !onAccountNavigate || !accountAccess()) return null;
    const ar = language === "ar";
    const accountNavigate = onAccountNavigate;
    const accountItem = `min-h-[58px] min-w-0 rounded-2xl flex flex-col items-center justify-center gap-1 text-center text-[10px] leading-tight font-bold text-[#62513A] group aria-[current=page]:text-[#1E2433] ${focusRing}`;
    const destinations = [
      { tab: "today", route: "today", id: "mobile-today-nav", label: t("today"), Icon: Home },
      { tab: "timeline", route: "moments", id: "mobile-moments-nav", label: ar ? "لحظاتي" : "Moments", Icon: BookOpen },
      { tab: "type_analysis", route: "discoveries", id: "mobile-discoveries-nav", label: ar ? copy.discoveries : "Insights", Icon: Activity },
      { tab: "calendar", route: null, id: "mobile-history-nav", label: ar ? "التقويم" : "Calendar", name: ar ? "السجل والتقويم" : "Calendar and history", Icon: CalendarDays },
      { tab: "profile", route: null, id: "mobile-profile-nav", label: ar ? "ملفي" : "Profile", name: ar ? "ملفي الشخصي" : "My profile", Icon: UserRound },
    ] as const;
    return <nav data-testid="account-mobile-navigation" aria-label={t("mainNav")}
      className="fixed bottom-0 left-0 right-0 z-40 px-2 pt-3 pb-[max(.65rem,env(safe-area-inset-bottom))] md:hidden bg-gradient-to-t from-[#F7F3EC] via-[#F7F3EC]/96 to-transparent">
      <div className="max-w-lg mx-auto grid grid-cols-5 items-center rounded-[24px] bg-[#FFFCF7] p-1 shadow-[0_10px_32px_rgba(48,38,28,.16)] border border-[#E7D9C8]">
        {destinations.map(({tab, route, id, label, Icon, ...entry}) => <button key={tab} type="button" data-testid={id}
          data-account-history-entry={tab === "calendar" ? "" : undefined} data-account-profile-entry={tab === "profile" ? "" : undefined}
          aria-label={"name" in entry ? entry.name : undefined} aria-current={activeTab === tab ? "page" : undefined} className={accountItem}
          onClick={() => { if (!accountAccess()) return; if (route) nav(tab, route, accountNavigate); else accountNavigate(tab); }}>
          <span className={iconChip} aria-hidden="true"><Icon className={icon}/></span><span className="max-w-full whitespace-nowrap">{label}</span>
        </button>)}
      </div>
    </nav>;
  }
  if (selectionOnly) {
    const guestItem = `min-h-[58px] min-w-0 rounded-2xl flex flex-col items-center justify-center gap-1 text-center text-[10px] leading-tight font-bold text-[#62513A] ${focusRing}`;
    const guestDestination = `${guestItem} group aria-[current=page]:text-[#1E2433]`;
    const guestIconChip = "flex h-7 w-9 items-center justify-center rounded-full border border-transparent group-aria-[current=page]:border-[#D1A76B] group-aria-[current=page]:bg-[#F5DFB7]";
    return (
      <nav data-testid="guest-mobile-navigation"
        className="fixed bottom-0 left-0 right-0 z-40 px-2 pt-3 pb-[max(.65rem,env(safe-area-inset-bottom))] md:hidden bg-gradient-to-t from-[#F7F3EC] via-[#F7F3EC]/96 to-transparent"
        aria-label={t("mainNav")}
      >
        <div className="max-w-lg mx-auto grid grid-cols-[1fr_1.35fr_1fr_1.35fr_1fr] items-center rounded-[24px] bg-[#FFFCF7] p-1 shadow-[0_10px_32px_rgba(48,38,28,.16)] border border-[#E7D9C8]">
          <button type="button" onClick={() => nav("today", "today")} data-testid="mobile-today-nav"
            aria-current={activeTab === "today" ? "page" : undefined} className={guestDestination}>
            <span className={guestIconChip} aria-hidden="true"><Home className={icon} /></span>
            <span>{t("today")}</span>
          </button>
          <button type="button" onClick={() => nav("timeline", "moments")} data-testid="mobile-moments-nav"
            aria-current={activeTab === "timeline" ? "page" : undefined} className={guestDestination}>
            <span className={guestIconChip} aria-hidden="true"><BookOpen className={icon} /></span>
            <span>{language === "ar" ? "اليوميات" : "Journal"}</span>
          </button>
          <button type="button" onClick={add} aria-label={t("add")} data-testid="primary-capture-button"
            className={`mx-auto flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#1E2433] text-white shadow-[0_5px_14px_rgba(30,36,51,.18)] ${focusRing}`}>
            <Plus className="h-7 w-7" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => nav("type_analysis", "discoveries")} data-testid="mobile-discoveries-nav"
            aria-current={activeTab === "type_analysis" ? "page" : undefined} className={guestDestination}>
            <span className={guestIconChip} aria-hidden="true"><Activity className={icon} /></span>
            <span>{copy.discoveries}</span>
          </button>
          <PersonalDataExportButton scope={scope} surface="bottom_nav" compact trackAnalytics={false} className={guestItem} iconClassName="w-5 h-5" />
        </div>
      </nav>
    );
  }
  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 px-3 pt-3 pb-[max(.65rem,env(safe-area-inset-bottom))] md:hidden bg-gradient-to-t from-[#F7F3EC] via-[#F7F3EC]/96 to-transparent"
      aria-label={t("mainNav")}
    >
      <div className="max-w-lg mx-auto grid grid-cols-6 items-end rounded-[28px] bg-[#FBF5EC] px-2 pt-2 pb-1.5 shadow-[0_10px_32px_rgba(48,38,28,.16)] border border-[#E7D9C8]">
        <button
          type="button"
          onClick={() => nav("type_analysis", "discoveries")}
          aria-current={activeTab === "type_analysis" ? "page" : undefined}
          className={destination}
        >
          <span className={iconChip} aria-hidden="true">
            <Activity className={icon} />
          </span>
          <span>{copy.discoveries}</span>
        </button>

        <button
          type="button"
          onClick={() => nav("timeline", "moments")}
          aria-current={activeTab === "timeline" ? "page" : undefined}
          className={destination}
          data-testid="mobile-moments-nav"
        >
          <span className={iconChip} aria-hidden="true">
            <BookOpen className={icon} />
          </span>
          <span>{copy.moments}</span>
        </button>
        <button
          type="button"
          onClick={add}
          className={`relative -mt-6 mx-auto w-full max-w-16 aspect-square min-h-11 rounded-full bg-[#526B48] text-white flex items-center justify-center shadow-[0_14px_30px_rgba(82,107,72,.34)] border-[5px] border-[#FBF5EC] ${focusRing}`}
          aria-label={t("add")}
          data-testid="primary-capture-button"
        >
          <Plus className="w-8 h-8" />
        </button>
        <button
          type="button"
          onClick={() => nav("today", "today")}
          aria-current={activeTab === "today" ? "page" : undefined}
          className={destination}
        >
          <span className={iconChip} aria-hidden="true">
            <CalendarDays className={icon} />
          </span>
          <span>{t("today")}</span>
        </button>
        <button
          type="button"
          onClick={() => nav("coach", "coach")}
          aria-current={activeTab === "coach" ? "page" : undefined}
          className={destination}
          data-testid="mobile-bottom-coach-nav"
        >
          <span className={iconChip} aria-hidden="true">
            <MessageSquare className={icon} />
          </span>
          <span>{t("navCoach")}</span>
        </button>

        <PersonalDataExportButton scope={scope}
          surface="bottom_nav"
          compact
          className={item}
          iconClassName="w-5 h-5"
        />
      </div>
    </nav>
  );
};
