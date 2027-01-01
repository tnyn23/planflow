// Ham thuan xu ly dinh dang thoi gian, nguon cuoc hop va tao noi dung HTML gon khi luu vao Ghi chu
import { escapeHtml } from "./helpers.ts";
import type { MeetingRecordDto } from "./ipc.ts";

export type MeetingIconKind = "meet" | "zoom" | "discord" | "edge" | "file";

export function formatMeetingClock(totalSecs: number): string {
  const safe = Math.max(0, Math.floor(totalSecs));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

export function parseTimestampToSecs(ts: string): number {
  const parts = ts
    .trim()
    .split(":")
    .map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

export function formatMeetingDurationVi(totalSecs: number): string {
  const safe = Math.max(0, Math.floor(totalSecs));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h} giờ ${m} phút`;
  if (m > 0) return `${m} phút ${s > 0 ? `${s} giây` : ""}`.trim();
  return `${s} giây`;
}

export function detectMeetingSourceKind(
  sourceKind: string,
  sourceLabel: string,
): MeetingIconKind {
  const label = sourceLabel.toLowerCase();
  if (label.includes("meet")) return "meet";
  if (label.includes("zoom")) return "zoom";
  if (label.includes("discord")) return "discord";
  if (sourceKind === "tab" || label.includes("edge") || label.includes("chrome")) return "edge";
  return "file";
}

export function buildMeetingNoteHtml(m: MeetingRecordDto): string {
  const decisionsHtml = m.key_decisions.length
    ? `<ul>${m.key_decisions.map((d) => `<li>${escapeHtml(d)}</li>`).join("")}</ul>`
    : `<p>Chưa ghi nhận quyết định riêng.</p>`;

  const actionsHtml = m.action_items.length
    ? `<ul>${m.action_items
        .map(
          (a) =>
            `<li><b>[${escapeHtml(a.priority)}]</b> ${escapeHtml(a.title)} (${escapeHtml(a.owner)}${a.due_date ? ` · ${escapeHtml(a.due_date)}` : ""})</li>`,
        )
        .join("")}</ul>`
    : `<p>Không có đầu việc phát sinh.</p>`;

  const industryLabel = m.industry_input.trim()
    ? m.industry_input.trim()
    : `${m.detected_industry} (AI tự nhận)`;

  return [
    `<h3>${escapeHtml(m.title)}</h3>`,
    `<p><i>${escapeHtml(m.created_at_iso)} · ${escapeHtml(formatMeetingDurationVi(m.duration_secs))} · ${escapeHtml(m.source_label)} · ${escapeHtml(industryLabel)}</i></p>`,
    `<h4>Tóm tắt nhanh</h4>`,
    `<p>${escapeHtml(m.note_summary)}</p>`,
    `<h4>Ý chính &amp; Quyết định</h4>`,
    decisionsHtml,
    `<h4>Đầu việc cần làm</h4>`,
    actionsHtml,
  ].join("");
}

export function buildMeetingNotePlain(m: MeetingRecordDto): string {
  const parts = [
    m.title,
    `${m.created_at_iso} - ${formatMeetingDurationVi(m.duration_secs)} - ${m.source_label}`,
    "",
    "Tom tat:",
    m.note_summary,
  ];
  if (m.key_decisions.length) {
    parts.push("", "Quyet dinh chinh:", ...m.key_decisions.map((d) => `- ${d}`));
  }
  if (m.action_items.length) {
    parts.push("", "Dau viec:", ...m.action_items.map((a) => `- [${a.priority}] ${a.title}`));
  }
  return parts.join("\n");
}
