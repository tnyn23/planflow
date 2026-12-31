import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  computeCommonTargets,
  extractImageUrlFromClipboard,
  pickDonutSlice,
} from "./converterMeta.ts";
import {
  buildAiNoteSuggestion,
  buildCompactPages,
  describeCountdown,
  extractUrlsFromText,
  generateTranscriptFromAudioName,
  inferNoteMeta,
  markdownToSafeHtml,
} from "./helpers.ts";
import { I18N_EN, I18N_VI } from "./i18n.ts";
import { buildIcsCalendar, parseIcsEvents } from "./ics.ts";
import { formatLunarLabel, solarToLunar } from "./lunar.ts";

test("solarToLunar computes exact Vietnamese Tet dates (UTC+7)", () => {
  const tet2025 = solarToLunar(29, 1, 2025, 7);
  assert.deepEqual({ d: tet2025.day, m: tet2025.month, y: tet2025.year }, { d: 1, m: 1, y: 2025 });

  const tet2026 = solarToLunar(17, 2, 2026, 7);
  assert.deepEqual({ d: tet2026.day, m: tet2026.month, y: tet2026.year }, { d: 1, m: 1, y: 2026 });

  const tet2027 = solarToLunar(6, 2, 2027, 7);
  assert.deepEqual({ d: tet2027.day, m: tet2027.month, y: tet2027.year }, { d: 1, m: 1, y: 2027 });

  const tet2028 = solarToLunar(26, 1, 2028, 7);
  assert.deepEqual({ d: tet2028.day, m: tet2028.month, y: tet2028.year }, { d: 1, m: 1, y: 2028 });

  const dec31 = solarToLunar(31, 12, 2026, 7);
  assert.equal(dec31.day, 23);
  assert.equal(dec31.month, 11);
  assert.equal(formatLunarLabel(2027, 1, 6), "1/1 ÂL");
});

test("parseIcsEvents reads sample lich-hen-mau.ics and round-trips buildIcsCalendar", () => {
  const samplePath = path.resolve("test-samples/docs/lich-hen-mau.ics");
  const raw = fs.readFileSync(samplePath, "utf8");
  const parsed = parseIcsEvents(raw);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].date, "2027-01-01");
  assert.equal(parsed[0].time, "09:00");
  assert.match(parsed[0].title, /Do an tot nghiep/);
  assert.equal(parsed[1].date, "2027-01-03");
  assert.equal(parsed[1].time, "17:00");

  const exported = buildIcsCalendar(
    [{ id: "m-1", title: "Nộp đồ án, bản PDF; cuối cùng", target_date: "2027-01-10" }],
    [{ id: "mk-1", date: "2027-01-05", time: "14:30", title: "Họp nhóm", note: "Mang laptop" }],
  );
  const reParsed = parseIcsEvents(exported);
  assert.equal(reParsed.length, 2);
  assert.equal(reParsed[0].title, "Nộp đồ án, bản PDF; cuối cùng");
  assert.equal(reParsed[1].time, "14:30");
  assert.equal(reParsed[1].note, "Mang laptop");
});

test("buildAiNoteSuggestion supports paragraphs, bullets, and Roman-numeral meeting format", () => {
  const raw =
    "Sáng nay họp nhóm đồ án với thầy Tuấn lúc 09:00 chốt nộp Chương 1-3 trước 17:00 ngày 03/01, sau đó bạn Nam gửi slide demo trước 15:00.";
  const paras = buildAiNoteSuggestion(raw, "paragraphs");
  assert.match(paras.html, /<p>/);
  assert.ok(paras.tasks.length >= 1);

  const bullets = buildAiNoteSuggestion(raw, "bullets");
  assert.match(bullets.html, /<ul><li>/);

  const meeting = buildAiNoteSuggestion(raw, "meeting");
  assert.match(meeting.html, /<h3>BIÊN BẢN HỌP<\/h3>/);
  assert.match(meeting.html, /I\. THỜI GIAN/);
  assert.match(meeting.html, /II\. NỘI DUNG/);
  assert.match(meeting.html, /III\. PHÂN CÔNG/);

  assert.match(generateTranscriptFromAudioName("hop-nhom-do-an.wav"), /đồ án/i);
});

test("i18n VI and EN dictionaries have identical keys and non-empty strings", () => {
  const viKeys = Object.keys(I18N_VI).sort();
  const enKeys = Object.keys(I18N_EN).sort();
  assert.deepEqual(viKeys, enKeys);
  for (const k of viKeys) {
    assert.ok(I18N_VI[k as keyof typeof I18N_VI].trim().length > 0, `Empty VI key: ${k}`);
    assert.ok(I18N_EN[k as keyof typeof I18N_EN].trim().length > 0, `Empty EN key: ${k}`);
  }
});

test("markdownToSafeHtml renders headings, lists, emphasis, inline code, and escapes XSS", () => {
  const md = [
    "### Đánh giá hôm nay",
    "Bạn đang **quá tải** *nhẹ* với `290m`.",
    "* Giữ 2 việc **MIT**",
    "* Dời việc dọn ảnh",
    "1. Làm Chương 2",
    "2. Gửi thầy Tuấn <script>alert(1)</script>",
  ].join("\n");
  const html = markdownToSafeHtml(md);
  assert.match(html, /<h4>Đánh giá hôm nay<\/h4>/);
  assert.match(html, /<b>quá tải<\/b>/);
  assert.match(html, /<i>nhẹ<\/i>/);
  assert.match(html, /<code[^>]*>290m<\/code>/);
  assert.match(html, /<ul><li>Giữ 2 việc <b>MIT<\/b><\/li><li>Dời việc dọn ảnh<\/li><\/ul>/);
  assert.match(html, /<ol><li>Làm Chương 2<\/li><li>Gửi thầy Tuấn &lt;script&gt;alert\(1\)&lt;\/script&gt;<\/li><\/ol>/);
  assert.ok(!html.includes("<script>"));
});

test("buildCompactPages keeps pagination bounded for 1000+ notes", () => {
  assert.deepEqual(buildCompactPages(1, 5), [1, 2, 3, 4, 5]);
  const start = buildCompactPages(1, 167);
  assert.deepEqual(start, [1, 2, 3, 4, "...", 167]);
  const mid = buildCompactPages(50, 167);
  assert.deepEqual(mid, [1, "...", 49, 50, 51, "...", 167]);
  assert.ok(mid.length <= 7);
  const end = buildCompactPages(167, 167);
  assert.deepEqual(end, [1, "...", 164, 165, 166, 167]);
});

test("inferNoteMeta and extractUrlsFromText handle Vietnamese notes cleanly", () => {
  assert.deepEqual(
    inferNoteMeta({ id: "n-1", title: "Nhật ký hôm nay — 31/12/2026" }, "2026-12-30"),
    { date: "2026-12-31", kind: "daily" },
  );
  assert.deepEqual(
    inferNoteMeta({ id: "n-2", title: "Biên bản họp nhóm Đồ án tốt nghiệp" }, "2026-12-30"),
    { date: "2026-12-30", kind: "meeting" },
  );
  assert.deepEqual(
    inferNoteMeta({ id: "n-3", title: "Checklist chuẩn bị CV & Thực tập" }, "2026-12-30"),
    { date: "2026-12-30", kind: "study" },
  );
  assert.deepEqual(
    extractUrlsFromText("Xem tài liệu tại https://docs.google.com/doc1, và https://github.com/tnyn23/planflow."),
    ["https://docs.google.com/doc1", "https://github.com/tnyn23/planflow"],
  );
});

test("describeCountdown formats done, overdue, today, soon, and upcoming milestones", () => {
  assert.deepEqual(describeCountdown("2027-01-03", "2026-12-31", "completed", 50), {
    text: "Hoàn thành",
    tone: "done",
  });
  assert.deepEqual(describeCountdown("2027-01-03", "2026-12-31", "active", 100), {
    text: "Hoàn thành",
    tone: "done",
  });
  assert.deepEqual(describeCountdown("2026-12-29", "2026-12-31", "active", 20), {
    text: "Quá hạn 2 ngày",
    tone: "danger",
  });
  assert.deepEqual(describeCountdown("2026-12-31", "2026-12-31", "active", 40), {
    text: "Hôm nay",
    tone: "danger",
  });
  assert.deepEqual(describeCountdown("2027-01-02", "2026-12-31", "active", 40), {
    text: "Còn 2 ngày",
    tone: "warn",
  });
  assert.deepEqual(describeCountdown("2027-01-10", "2026-12-31", "active", 40), {
    text: "Còn 10 ngày",
    tone: "muted",
  });
});

test("computeCommonTargets and pickDonutSlice match Filee radial behavior", () => {
  assert.deepEqual(
    computeCommonTargets(["report.docx", "slides.pptx", "budget.xlsx"]).map((o) => o.to),
    ["pdf"],
  );
  assert.deepEqual(
    computeCommonTargets(["budget.xlsx"]).map((o) => o.to),
    ["pdf", "csv", "html", "json"],
  );
  const heicTargets = computeCommonTargets(["IMG_001.HEIC"]).map((o) => o.to);
  for (const expected of ["png", "jpg", "jpg70", "webp", "pdf"]) {
    assert.ok(heicTargets.includes(expected), `Expected ${expected} for HEIC`);
  }
  const movTargets = computeCommonTargets(["clip.mov"]).map((o) => o.to);
  for (const expected of ["mp4", "mp4_720p", "webm", "gif", "mp3"]) {
    assert.ok(movTargets.includes(expected), `Expected ${expected} for MOV`);
  }
  const wavTargets = computeCommonTargets(["voice.wav"]).map((o) => o.to);
  assert.ok(!wavTargets.includes("wav"));
  for (const expected of ["mp3", "m4a", "flac"]) {
    assert.ok(wavTargets.includes(expected), `Expected ${expected} for WAV`);
  }
  assert.deepEqual(computeCommonTargets(["report.docx", "unknown.bin"]), []);

  // Lat 0 nam o dinh 12 gio, ngoai/trong ban kinh tra null
  assert.equal(pickDonutSlice(0, -100, 4, 52, 148), 0);
  assert.equal(pickDonutSlice(100, 0, 4, 52, 148), 1);
  assert.equal(pickDonutSlice(0, 100, 4, 52, 148), 2);
  assert.equal(pickDonutSlice(-100, 0, 4, 52, 148), 3);
  assert.equal(pickDonutSlice(0, -10, 4, 52, 148), null);
  assert.equal(pickDonutSlice(0, -200, 4, 52, 148), null);
});

test("extractImageUrlFromClipboard handles plain URL, HTML img src, and rejects plain text", () => {
  assert.equal(
    extractImageUrlFromClipboard("https://example.com/photo.png?size=lg", ""),
    "https://example.com/photo.png?size=lg",
  );
  assert.equal(
    extractImageUrlFromClipboard(
      "",
      '<meta><img alt="demo" src="https://cdn.example.com/pic?a=1&amp;w=800" />',
    ),
    "https://cdn.example.com/pic?a=1&w=800",
  );
  assert.equal(extractImageUrlFromClipboard("xin chao day la van ban thuong", ""), null);
  assert.equal(extractImageUrlFromClipboard("ftp://example.com/a.png", ""), null);
});
