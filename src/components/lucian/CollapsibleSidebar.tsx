// Lucian UX/UI Prompt #417 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#417
// Thanh ben thu gon lo xo (232px <-> 64px) voi 5 nhom thong minh theo co che Accordion mo 1 nhanh
import { Fragment, useEffect, useLayoutEffect, useRef } from "react";

import { PAPER_THEMES } from "../../lib/helpers";
import { tr } from "../../lib/i18n";
import { SidebarGroupId, usePlanFlowStore } from "../../store/usePlanFlowStore";
import { Calendar, DocumentText, Microphone3, Restart, Settings, Widget2 } from "../icons/SolarIcons";

interface SubLink {
  key: string;
  label: string;
  dot?: string;
  meta?: string;
  active: boolean;
  onClick: () => void;
}

interface SidebarGroup {
  id: SidebarGroupId | "settings";
  label: string;
  icon: typeof Widget2;
  color: string;
  badge?: number | null;
  subs: SubLink[];
  onParentClick: () => void;
}

export function CollapsibleSidebar() {
  const {
    activeTab,
    sidebarRail,
    sidebarOpenGroup,
    meetingSubView,
    selectedDate,
    settings,
    dayTasks,
    weekTasks,
    weeklyWaitingOnly,
    activeNoteId,
    extras,
    setActiveTab,
    setSidebarRail,
    setSidebarOpenGroup,
    setMeetingSubView,
    setWeeklyWaitingOnly,
    setActiveNoteId,
    setSettingsOpen,
  } = usePlanFlowStore();

  const navRef = useRef<HTMLUListElement | null>(null);
  const pillRef = useRef<HTMLLIElement | null>(null);
  const lastPyRef = useRef<number | null>(null);

  const openTodayCount = dayTasks.filter((t) => t.status !== "done").length;
  const waitCount = weekTasks.filter((t) => Boolean(t.waiting_for_person)).length;

  const activeGroup: SidebarGroupId =
    activeTab === "dashboard"
      ? "dashboard"
      : activeTab === "daily" || activeTab === "weekly" || activeTab === "calendar"
        ? "plan"
        : activeTab === "meetings"
          ? "meetings"
          : activeTab === "converter"
            ? "converter"
            : "notes";

  // Sidebar luon giu co dinh toi da 3 ghi chu gan nhat (uu tien ghi chu dang mo), tranh bung tran khi co 1000+ ghi chu
  const sidebarNotes = (() => {
    const activeNote = extras.notes.find((n) => n.id === activeNoteId);
    const rest = extras.notes.filter((n) => n.id !== activeNoteId);
    return (activeNote ? [activeNote, ...rest] : extras.notes).slice(0, 3);
  })();

  const groups: SidebarGroup[] = [
    {
      id: "dashboard",
      label: tr(settings.language, "nav.dashboard"),
      icon: Widget2,
      color: "#c96442",
      subs: [],
      onParentClick: () => {
        setActiveTab("dashboard");
        setSidebarOpenGroup(null);
      },
    },
    {
      id: "plan",
      label: tr(settings.language, "nav.plan"),
      icon: Calendar,
      color: "#d98a3c",
      badge: openTodayCount > 0 ? openTodayCount : null,
      onParentClick: () => {
        if (activeGroup === "plan" && !sidebarRail) {
          setSidebarOpenGroup(sidebarOpenGroup === "plan" ? null : "plan");
          return;
        }
        setActiveTab("daily");
        setWeeklyWaitingOnly(false);
        if (!sidebarRail) setSidebarOpenGroup("plan");
      },
      subs: [
        {
          key: "today",
          label: tr(settings.language, "nav.today"),
          dot: "#c96442",
          meta: openTodayCount ? String(openTodayCount) : undefined,
          active: activeTab === "daily",
          onClick: () => {
            setActiveTab("daily");
            setSidebarOpenGroup("plan");
          },
        },
        {
          key: "weekly",
          label: tr(settings.language, "nav.weekly"),
          dot: "#d98a3c",
          active: activeTab === "weekly" && !weeklyWaitingOnly,
          onClick: () => {
            setActiveTab("weekly");
            setWeeklyWaitingOnly(false);
            setSidebarOpenGroup("plan");
          },
        },
        {
          key: "calendar",
          label: tr(settings.language, "nav.calendar"),
          dot: "#2f9e66",
          active: activeTab === "calendar",
          onClick: () => {
            setActiveTab("calendar");
            setSidebarOpenGroup("plan");
          },
        },
        {
          key: "waiting",
          label: tr(settings.language, "nav.waiting"),
          dot: "#4f93d2",
          meta: waitCount ? String(waitCount) : undefined,
          active: activeTab === "weekly" && weeklyWaitingOnly,
          onClick: () => {
            setActiveTab("weekly");
            setWeeklyWaitingOnly(true);
            setSidebarOpenGroup("plan");
          },
        },
      ],
    },
    {
      id: "notes",
      label: tr(settings.language, "nav.notes"),
      icon: DocumentText,
      color: "#3f8f5f",
      onParentClick: () => {
        if (activeGroup === "notes" && !sidebarRail) {
          setSidebarOpenGroup(sidebarOpenGroup === "notes" ? null : "notes");
          return;
        }
        setActiveTab("notes");
        if (!sidebarRail) setSidebarOpenGroup("notes");
      },
      subs: [
        ...sidebarNotes.map((n) => {
          const pt = PAPER_THEMES.find((p) => p.id === n.paper) ?? PAPER_THEMES[0];
          return {
            key: n.id,
            label: n.title,
            dot: pt.swatch,
            active: activeTab === "notes" && activeNoteId === n.id,
            onClick: () => {
              setActiveTab("notes");
              setActiveNoteId(n.id);
              setSidebarOpenGroup("notes");
            },
          };
        }),
        ...(extras.notes.length > 0
          ? [
              {
                key: "notes-all",
                label: `Kho Ghi chú (${extras.notes.length})`,
                active: false,
                onClick: () => {
                  setActiveTab("notes");
                  setSidebarOpenGroup("notes");
                  window.setTimeout(() => {
                    window.dispatchEvent(new Event("planflow:open-notes-library"));
                  }, 60);
                },
              },
            ]
          : []),
      ],
    },
    {
      id: "meetings",
      label: tr(settings.language, "nav.meetings"),
      icon: Microphone3,
      color: "#7c3aed",
      onParentClick: () => {
        if (activeGroup === "meetings" && !sidebarRail) {
          setSidebarOpenGroup(sidebarOpenGroup === "meetings" ? null : "meetings");
          return;
        }
        setActiveTab("meetings");
        if (!sidebarRail) setSidebarOpenGroup("meetings");
      },
      subs: [
        {
          key: "meeting-record",
          label: "Ghi phiên mới",
          dot: "#c96442",
          active: activeTab === "meetings" && meetingSubView === "record",
          onClick: () => {
            setActiveTab("meetings");
            setMeetingSubView("record");
            setSidebarOpenGroup("meetings");
          },
        },
        {
          key: "meeting-archive",
          label: "Lưu trữ biên bản",
          dot: "#7c3aed",
          active: activeTab === "meetings" && meetingSubView === "archive",
          onClick: () => {
            setActiveTab("meetings");
            setMeetingSubView("archive");
            setSidebarOpenGroup("meetings");
          },
        },
      ],
    },
    {
      id: "converter",
      label: tr(settings.language, "nav.converter"),
      icon: Restart,
      color: "#4f93d2",
      subs: [],
      onParentClick: () => {
        setActiveTab("converter");
        setSidebarOpenGroup(null);
      },
    },
    {
      id: "settings",
      label: tr(settings.language, "header.settings"),
      icon: Settings,
      color: "#6e675b",
      subs: [],
      onParentClick: () => setSettingsOpen(true),
    },
  ];

  const syncPill = () => {
    const nav = navRef.current;
    const pl = pillRef.current;
    if (!nav || !pl) return;
    const activeBtn = nav.querySelector<HTMLElement>('.u417-it[aria-current="page"]');
    const grp = activeBtn?.closest<HTMLElement>("li.u417-group");
    if (!grp) return;
    const targetPy = grp.offsetTop;
    if (lastPyRef.current === null) {
      pl.style.transition = "none";
      pl.style.setProperty("--py", `${targetPy}px`);
      void pl.offsetWidth;
      pl.style.transition = "";
    } else {
      pl.style.setProperty("--py", `${targetPy}px`);
    }
    lastPyRef.current = targetPy;
  };

  useLayoutEffect(() => {
    syncPill();
    const t = window.setTimeout(syncPill, 380);
    return () => window.clearTimeout(t);
  }, [activeGroup, sidebarOpenGroup, sidebarRail, selectedDate, extras.notes.length]);

  useEffect(() => {
    const onResize = () => syncPill();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return (
    <div className={`ux u417 ${sidebarRail ? "is-rail" : ""}`}>
      <aside className="u417-sb" id="u417Sidebar" aria-label="Thanh điều hướng PlanFlow">
        <div className="u417-hd">
          <span className="u417-mk" aria-hidden="true">
            <svg viewBox="0 0 17 17">
              <path d="M3.7 10.8a4.8 4.8 0 0 1 9.6 0" />
              <path d="M2.2 13.8h12.6" />
            </svg>
          </span>
          <b className="u417-lb text-[14.5px] font-extrabold tracking-tight">PlanFlow</b>
        </div>

        <ul className="u417-nav" ref={navRef}>
          <li className="u417-pl" ref={pillRef} aria-hidden="true" />
          {groups.map((g, idx) => {
            const Icon = g.icon;
            const hasSubs = g.subs.length > 0;
            const isOpen = hasSubs && sidebarOpenGroup === g.id;
            const isCurrent = g.id === activeGroup;
            return (
              <Fragment key={g.id}>
                {g.id === "settings" && <li className="u417-div" aria-hidden="true" />}
                <li className={`u417-group ${isOpen ? "is-open" : ""}`}>
                  <div className="u417-row">
                    <button
                      type="button"
                      className="u417-it"
                      aria-current={isCurrent ? "page" : undefined}
                      title={g.label}
                      onClick={g.onParentClick}
                      onKeyDown={(e) => {
                        const btns = Array.from(
                          navRef.current?.querySelectorAll<HTMLButtonElement>(".u417-it") ?? [],
                        );
                        const next =
                          e.key === "ArrowDown" ? idx + 1 : e.key === "ArrowUp" ? idx - 1 : null;
                        if (next !== null && btns[next]) {
                          e.preventDefault();
                          btns[next].focus();
                        }
                      }}
                    >
                      <Icon weight="BoldDuotone" size={18} color={g.color} />
                      <span className="u417-lb">{g.label}</span>
                      {g.badge ? (
                        <span className="u417-bd" aria-hidden="true">
                          {g.badge}
                        </span>
                      ) : null}
                    </button>
                    {hasSubs && (
                      <button
                        type="button"
                        className="u417-ch"
                        aria-expanded={isOpen}
                        aria-label={`Sổ mục con ${g.label}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSidebarOpenGroup(
                            sidebarOpenGroup === g.id ? null : (g.id as SidebarGroupId),
                          );
                        }}
                      >
                        <svg viewBox="0 0 12 12" aria-hidden="true">
                          <path d="M4.5 2.5 8 6l-3.5 3.5" />
                        </svg>
                      </button>
                    )}
                  </div>
                  {hasSubs && (
                    <div className="u417-sub-wrap">
                      <ul className="u417-sub">
                        {g.subs.map((s) => (
                          <li key={s.key}>
                            <button
                              type="button"
                              className={`u417-sub-btn ${s.active ? "active" : ""}`}
                              onClick={s.onClick}
                            >
                              <span
                                className="u417-sub-dot"
                                style={{ backgroundColor: s.dot ?? "currentColor" }}
                              />
                              <span className="truncate">{s.label}</span>
                              {s.meta && (
                                <span className="pf-mono ml-auto text-[10.5px] opacity-70">
                                  {s.meta}
                                </span>
                              )}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              </Fragment>
            );
          })}
        </ul>

        <button
          type="button"
          className="u417-tg"
          aria-controls="u417Sidebar"
          aria-expanded={!sidebarRail}
          aria-label={sidebarRail ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
          onClick={() => setSidebarRail(!sidebarRail)}
        >
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d="M7.5 2.5 4 6l3.5 3.5" />
          </svg>
        </button>
      </aside>
    </div>
  );
}
