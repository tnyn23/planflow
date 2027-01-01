// Tu dien song ngu VI / EN nhe, phang, khong can thu vien ngoai
export type UiLang = "vi" | "en";

export const I18N_VI = {
  "app.subtitle": "Sổ tay Công việc & Kế hoạch",
  "header.searchPlaceholder": "Tìm việc, ghi chú, lệnh nhanh...",
  "header.settings": "Cài đặt",
  "nav.dashboard": "Tổng quan",
  "nav.plan": "Kế hoạch",
  "nav.today": "Hôm nay",
  "nav.weekly": "Tuần này",
  "nav.calendar": "Lịch & Âm lịch",
  "nav.waiting": "Đang chờ phản hồi",
  "nav.notes": "Ghi chú",
  "nav.meetings": "Họp & Bóc băng",
  "nav.converter": "Đổi file",
  "weekly.all": "Theo ngày (T2–CN)",
  "weekly.someday": "Chưa xếp ngày",
  "settings.title": "Cài đặt & Trợ lý AI",
  "settings.close": "Đóng",
  "settings.tab.appearance": "Giao diện",
  "settings.tab.aiConnect": "Kết nối AI",
  "settings.tab.aiTrain": "Dạy AI",
  "settings.tab.data": "Dữ liệu",
  "status.connected": "Đã kết nối",
  "status.offline": "Offline",
  "calendar.monthView": "Lịch Tháng",
  "calendar.timelineView": "Dòng thời gian",
} as const;

export type I18nKey = keyof typeof I18N_VI;

export const I18N_EN: Record<I18nKey, string> = {
  "app.subtitle": "Personal Notes & Daily Planner",
  "header.searchPlaceholder": "Search tasks, notes, commands...",
  "header.settings": "Settings",
  "nav.dashboard": "Dashboard",
  "nav.plan": "Planner",
  "nav.today": "Today",
  "nav.weekly": "This Week",
  "nav.calendar": "Calendar & Lunar",
  "nav.waiting": "Waiting On",
  "nav.notes": "Notes",
  "nav.meetings": "Meetings",
  "nav.converter": "Converter",
  "weekly.all": "By Day (Mon–Sun)",
  "weekly.someday": "Unscheduled",
  "settings.title": "Settings & AI Assistant",
  "settings.close": "Close",
  "settings.tab.appearance": "Appearance",
  "settings.tab.aiConnect": "AI Connect",
  "settings.tab.aiTrain": "Train AI",
  "settings.tab.data": "Data & Trash",
  "status.connected": "Connected",
  "status.offline": "Offline",
  "calendar.monthView": "Month View",
  "calendar.timelineView": "Timeline",
};

export function tr(lang: string, key: I18nKey): string {
  return lang === "en" ? I18N_EN[key] : I18N_VI[key];
}
