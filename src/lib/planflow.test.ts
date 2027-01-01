import assert from "node:assert/strict";
import test from "node:test";

import {
  buildMeetingNoteHtml,
  detectMeetingSourceKind,
  formatMeetingClock,
  formatMeetingDurationVi,
  parseTimestampToSecs,
} from "./meetings.ts";
import {
  findDuplicateTaskInDay,
  findTimeboxConflict,
  inferPlannedDateFromText,
  inferTaskDateWithNoteContext,
  inferTimeboxStartFromText,
} from "./dateParser.ts";
import {
  computeCommonTargets,
  detectConverterGroup,
  extractImageUrlFromClipboard,
  pickDonutSlice,
  resolveDonutTargets,
} from "./converterMeta.ts";
import {
  buildAiNoteSuggestion,
  buildCompactPages,
  buildSevenDayRhythm,
  computeFiveAreaBalance,
  describeCountdown,
  extractUrlsFromText,
  generateTranscriptFromAudioName,
  inferNoteMeta,
  markdownToSafeHtml,
} from "./helpers.ts";
import { I18N_EN, I18N_VI } from "./i18n.ts";
import { formatLunarLabel, solarToLunar } from "./lunar.ts";
import {
  buildTimeboxSlots,
  detectTimeboxOverlaps,
  formatDurationLabel,
  formatMinsToHHMM,
  parseHHMMToMins,
  planExplicitTimebox,
  planSmartTimebox,
  resolveNowLinePlacement,
} from "./timebox.ts";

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

test("timebox helpers format durations, preserve custom slots, detect overlaps, and smart-plan", () => {
  assert.equal(formatDurationLabel(45), "45p");
  assert.equal(formatDurationLabel(60), "1h");
  assert.equal(formatDurationLabel(90), "1h30");
  assert.equal(formatDurationLabel(125), "2h05");
  assert.equal(parseHHMMToMins("09:15"), 555);
  assert.equal(parseHHMMToMins("25:00"), null);
  assert.equal(formatMinsToHHMM(555), "09:15");

  const slots = buildTimeboxSlots(
    { startHour: 8, endHour: 14, stepMins: 60 },
    [
      { id: "t1", timebox_start_min: 555, estimate_minutes: 30 }, // 09:15-09:45 (moc le)
      { id: "t2", timebox_start_min: 600, estimate_minutes: 90 }, // 10:00-11:30 -> an 11:00 trong
      { id: "t3", timebox_start_min: 690, estimate_minutes: 90 }, // 11:30-13:00 -> an 12:00 trong
      { id: "t4", timebox_start_min: 1320, estimate_minutes: 30 }, // 22:00 ngoai khung
    ],
  );
  assert.deepEqual(
    slots.map((s) => s.label),
    ["08:00", "09:00", "09:15", "10:00", "11:30", "13:00", "22:00"],
  );
  assert.equal(slots.find((s) => s.label === "09:15")?.isCustom, true);
  assert.equal(slots.find((s) => s.label === "22:00")?.isCustom, true);

  // Neu co viec that su bat dau luc 11:00 (trung gio voi 10:00-11:30) thi van giu moc 11:00 de canh bao
  const slotsWithOverlap = buildTimeboxSlots(
    { startHour: 10, endHour: 13, stepMins: 60 },
    [
      { id: "a", timebox_start_min: 600, estimate_minutes: 90 },
      { id: "b", timebox_start_min: 660, estimate_minutes: 30 },
    ],
  );
  assert.deepEqual(
    slotsWithOverlap.map((s) => s.label),
    ["10:00", "11:00", "12:00"],
  );

  const overlaps = detectTimeboxOverlaps([
    { id: "a", timebox_start_min: 540, estimate_minutes: 90 }, // 09:00-10:30
    { id: "b", timebox_start_min: 600, estimate_minutes: 60 }, // 10:00-11:00 -> trung 30p
  ]);
  assert.deepEqual(overlaps.b, { overlapMins: 30, suggestedStartMin: 630 });
  assert.equal(overlaps.a, undefined);

  const plan = planSmartTimebox(
    [
      { id: "busy", status: "todo", is_mit: false, priority: "P2", estimate_minutes: 60, timebox_start_min: 480 }, // 08:00-09:00
      { id: "p3", status: "todo", is_mit: false, priority: "P3", estimate_minutes: 30, timebox_start_min: null },
      { id: "mit", status: "todo", is_mit: true, priority: "P2", estimate_minutes: 60, timebox_start_min: null },
      { id: "p1", status: "todo", is_mit: false, priority: "P1", estimate_minutes: 30, timebox_start_min: null },
      { id: "done", status: "done", is_mit: true, priority: "P1", estimate_minutes: 30, timebox_start_min: null },
    ],
    { startHour: 8, endHour: 13, stepMins: 60 },
  );
  assert.deepEqual(plan, [
    { id: "mit", startMin: 555 }, // 09:15 (nghi 15p sau 09:00)
    { id: "p1", startMin: 630 }, // 10:30 (nghi 15p sau 10:15)
    { id: "p3", startMin: 675 }, // 11:15 (nghi 15p sau 11:00)
  ]);
});

test("inferPlannedDateFromText resolves Vietnamese weekdays, relative dates, and ignores chapter fractions", () => {
  const todayFri = "2027-01-01"; // Thu 6

  const sat = inferPlannedDateFromText("Thứ 7 chạy bền 5km", todayFri);
  assert.deepEqual(sat, { iso: "2027-01-02", label: "T7 ngày 2/1", shortDate: "02/01", matched: true });

  const sun = inferPlannedDateFromText("Chủ nhật nộp bản thảo Chương 1-3", todayFri);
  assert.deepEqual(sun, { iso: "2027-01-03", label: "CN ngày 3/1", shortDate: "03/01", matched: true });

  assert.equal(inferPlannedDateFromText("T7 họp nhóm", todayFri).iso, "2027-01-02");
  assert.equal(inferPlannedDateFromText("CN về quê", todayFri).iso, "2027-01-03");
  assert.equal(inferPlannedDateFromText("Thứ 2 tuần sau nộp CV", todayFri).iso, "2027-01-04");
  assert.equal(inferPlannedDateFromText("Thứ 6 tuần sau tổng kết", todayFri).iso, "2027-01-08");
  assert.equal(inferPlannedDateFromText("Ngày mai đi siêu thị", todayFri).iso, "2027-01-02");

  const chapter = inferPlannedDateFromText("Hoàn thiện chương 1/3 đồ án", todayFri, "2027-01-01");
  assert.equal(chapter.matched, false);
  assert.equal(chapter.iso, "2027-01-01");

  assert.equal(inferPlannedDateFromText("Hạn nộp ngày 05/01", todayFri).iso, "2027-01-05");
  assert.equal(inferPlannedDateFromText("Chủ nhật đi ăn (dời từ thứ 2)", todayFri).iso, "2027-01-03");
});

test("buildAiNoteSuggestion carries weekday headings down to child tasks", () => {
  const note = [
    "Thứ 7:",
    "- Chạy bền 5km sáng sớm",
    "- Sửa báo cáo Chương 1",
    "Chủ nhật:",
    "- Nộp bản thảo Chương 1-3",
  ].join("\n");
  const res = buildAiNoteSuggestion(note, "bullets");
  assert.deepEqual(res.tasks, [
    "Thứ 7: Chạy bền 5km sáng sớm",
    "Thứ 7: Sửa báo cáo Chương 1",
    "Chủ nhật: Nộp bản thảo Chương 1-3",
  ]);
});

test("inferTaskDateWithNoteContext infers weekday from noteBody or aiDraftHtml when task omits date", () => {
  const todayFri = "2027-01-01";
  const body = "Thứ 7:\n- Chạy bền 5km ở công viên\nChủ nhật:\n- Nộp báo cáo đồ án";

  const sat = inferTaskDateWithNoteContext("Chạy bền 5km ở công viên", body, "", todayFri);
  assert.deepEqual(sat, { iso: "2027-01-02", label: "T7 ngày 2/1", shortDate: "02/01", matched: true });

  const sun = inferTaskDateWithNoteContext("Nộp báo cáo đồ án", body, "", todayFri);
  assert.deepEqual(sun, { iso: "2027-01-03", label: "CN ngày 3/1", shortDate: "03/01", matched: true });

  const fromHtml = inferTaskDateWithNoteContext(
    "Gửi slide cho thầy Tuấn",
    "",
    "<h4>Chủ nhật</h4><ul><li>Gửi slide cho thầy Tuấn</li></ul>",
    todayFri,
  );
  assert.deepEqual(fromHtml, { iso: "2027-01-03", label: "CN ngày 3/1", shortDate: "03/01", matched: true });
});

test("inferTimeboxStartFromText parses Vietnamese clock times and ignores durations", () => {
  assert.equal(inferTimeboxStartFromText("Tham gia đá bóng lúc 17h thứ 7"), 1020);
  assert.equal(inferTimeboxStartFromText("Đi liên hoan lớp lúc 20h thứ 7"), 1200);
  assert.equal(inferTimeboxStartFromText("Ăn tối Quán Tây Bắc lúc 19h30 chủ nhật"), 1170);
  assert.equal(inferTimeboxStartFromText("7h tối họp nhóm"), 1140);
  assert.equal(inferTimeboxStartFromText("8 giờ rưỡi sáng đi học"), 510);
  assert.equal(inferTimeboxStartFromText("Học trong 2h ~90m"), null);
});

test("findTimeboxConflict detects overlaps on same day for unfinished tasks only", () => {
  const existing = [
    {
      id: "t-long",
      title: "Tổng hợp và viết Chương 2 và 3",
      planned_date: "2027-01-02",
      status: "todo",
      timebox_start_min: 16 * 60 + 30,
      estimate_minutes: 240,
    },
    {
      id: "t-done",
      title: "Việc đã xong",
      planned_date: "2027-01-02",
      status: "done",
      timebox_start_min: 17 * 60,
      estimate_minutes: 60,
    },
  ];
  assert.equal(findTimeboxConflict(existing, "2027-01-02", 17 * 60, 45)?.id, "t-long");
  assert.equal(findTimeboxConflict(existing, "2027-01-03", 17 * 60, 45), null);
  assert.equal(
    findTimeboxConflict(
      [existing[1]],
      "2027-01-02",
      17 * 60,
      45,
    ),
    null,
  );
});

test("planExplicitTimebox places only tasks with explicit clock times and flags overlaps", () => {
  const tasks = [
    {
      id: "busy",
      title: "Viết Chương 2 và 3",
      status: "todo",
      timebox_start_min: 16 * 60 + 30,
      estimate_minutes: 240,
    },
    {
      id: "football",
      title: "Tham gia đá bóng lúc 17h thứ 7",
      status: "todo",
      timebox_start_min: null,
      estimate_minutes: 90,
    },
    {
      id: "party",
      title: "Đi liên hoan lớp lúc 20h thứ 7",
      status: "todo",
      timebox_start_min: null,
      estimate_minutes: 45,
    },
    {
      id: "meeting",
      title: "Họp nhóm 12h",
      status: "todo",
      timebox_start_min: null,
      estimate_minutes: 45,
    },
    {
      id: "flexible",
      title: "Viết nháp Chương 1",
      status: "todo",
      timebox_start_min: null,
      estimate_minutes: 60,
    },
    {
      id: "done-item",
      title: "Đi ăn sáng lúc 8h",
      status: "done",
      timebox_start_min: null,
      estimate_minutes: 30,
    },
  ];
  assert.deepEqual(planExplicitTimebox(tasks, inferTimeboxStartFromText), [
    { id: "football", startMin: 17 * 60, hasConflict: true },
    { id: "party", startMin: 20 * 60, hasConflict: true },
    { id: "meeting", startMin: 12 * 60, hasConflict: false },
  ]);
});

test("findDuplicateTaskInDay blocks case/whitespace duplicates on same day for unfinished tasks", () => {
  const existing = [
    { title: "Đá bóng lúc 16h chủ nhật", planned_date: "2027-01-03", status: "todo" },
    { title: "Việc cũ đã xong", planned_date: "2027-01-03", status: "done" },
  ];
  assert.ok(findDuplicateTaskInDay(existing, "2027-01-03", "  đá   bóng lúc 16h Chủ Nhật "));
  assert.equal(findDuplicateTaskInDay(existing, "2027-01-04", "Đá bóng lúc 16h chủ nhật"), null);
  assert.equal(findDuplicateTaskInDay(existing, "2027-01-03", "Việc cũ đã xong"), null);
});

test("detectConverterGroup and resolveDonutTargets map 4 groups and prioritize dropped files", () => {
  assert.equal(detectConverterGroup("docx"), "doc");
  assert.equal(detectConverterGroup("xlsx"), "doc");
  assert.equal(detectConverterGroup("png"), "img");
  assert.equal(detectConverterGroup("HEIC"), "img");
  assert.equal(detectConverterGroup(".mp4"), "vid");
  assert.equal(detectConverterGroup("mov"), "vid");
  assert.equal(detectConverterGroup("mp3"), "aud");
  assert.equal(detectConverterGroup("m4a"), "aud");
  assert.equal(detectConverterGroup("unknown"), "doc");

  const imgSlices = resolveDonutTargets([], "img").map((o) => o.to);
  assert.ok(imgSlices.includes("png"));
  assert.ok(imgSlices.includes("jpg70"));
  assert.ok(imgSlices.includes("webp"));

  const vidSlices = resolveDonutTargets([], "vid").map((o) => o.to);
  assert.ok(vidSlices.includes("mp4"));
  assert.ok(vidSlices.includes("mp4_720p"));
  assert.ok(vidSlices.includes("gif"));
  assert.ok(vidSlices.includes("mp3"));

  const fileSlices = resolveDonutTargets(["report.docx"], "img").map((o) => o.to);
  assert.ok(fileSlices.includes("pdf"));
  assert.ok(fileSlices.includes("html"));
  assert.ok(fileSlices.includes("epub"));
  assert.equal(fileSlices.includes("webp"), false);
});

test("resolveNowLinePlacement places realtime bar before first slot, in between, and after last slot", () => {
  const slots = buildTimeboxSlots({ startHour: 8, endHour: 22, stepMins: 60 }, []);
  const lastIdx = slots.length - 1;
  assert.deepEqual(resolveNowLinePlacement(slots, 21 * 60 + 3, false), { kind: "none" });
  assert.deepEqual(resolveNowLinePlacement([], 10 * 60, true), { kind: "none" });
  assert.deepEqual(resolveNowLinePlacement(slots, 7 * 60 + 15, true), {
    kind: "before_slot",
    index: 0,
  });
  assert.deepEqual(resolveNowLinePlacement(slots, 8 * 60, true), {
    kind: "before_slot",
    index: 0,
  });
  assert.deepEqual(resolveNowLinePlacement(slots, 10 * 60 + 15, true), {
    kind: "before_slot",
    index: 3,
  });
  assert.deepEqual(resolveNowLinePlacement(slots, 21 * 60, true), {
    kind: "before_slot",
    index: lastIdx,
  });
  assert.deepEqual(resolveNowLinePlacement(slots, 21 * 60 + 3, true), { kind: "after_last" });
  assert.deepEqual(resolveNowLinePlacement(slots, 23 * 60 + 59, true), { kind: "after_last" });
});

test("computeFiveAreaBalance uses all 5 TASK_CATEGORIES, ignores archived, and finds lowestArea", () => {
  const res = computeFiveAreaBalance([
    { category: "work", status: "done" },
    { category: "work", status: "todo" },
    { category: "work", status: "archived" },
    { category: "finance", status: "done" },
    { category: "health", status: "todo" },
  ]);
  assert.equal(res.areas.length, 5);
  assert.deepEqual(
    res.areas.map((a) => [a.id, a.done, a.total, a.pct]),
    [
      ["work", 1, 2, 50],
      ["finance", 1, 1, 100],
      ["health", 0, 1, 0],
      ["family", 0, 0, 0],
      ["personal", 0, 0, 0],
    ],
  );
  assert.equal(res.lowestArea?.id, "health");
  assert.equal(computeFiveAreaBalance([]).lowestArea, null);
});

test("buildSevenDayRhythm builds Mon-Sun containing todayIso and computes daily percentages", () => {
  // 2027-01-01 is Friday
  const days = buildSevenDayRhythm(
    [
      { planned_date: "2026-12-28", status: "done" },
      { planned_date: "2027-01-01", status: "done" },
      { planned_date: "2027-01-01", status: "todo" },
      { planned_date: "2027-01-01", status: "archived" },
    ],
    "2027-01-01",
  );
  assert.equal(days.length, 7);
  assert.equal(days[0].iso, "2026-12-28");
  assert.equal(days[0].dow, "T2");
  assert.equal(days[0].pct, 100);
  assert.equal(days[4].iso, "2027-01-01");
  assert.equal(days[4].isToday, true);
  assert.equal(days[4].done, 1);
  assert.equal(days[4].total, 2);
  assert.equal(days[4].pct, 50);
  assert.equal(days[6].iso, "2027-01-03");
  assert.equal(days[6].dow, "CN");
});

test("meetings helpers format clocks, detect brand source icons, and escape note HTML", () => {
  assert.equal(formatMeetingClock(0), "00:00:00");
  assert.equal(formatMeetingClock(2538), "00:42:18");
  assert.equal(formatMeetingClock(3725), "01:02:05");
  assert.equal(parseTimestampToSecs("04:12"), 252);
  assert.equal(parseTimestampToSecs("1:02:05"), 3725);
  assert.equal(parseTimestampToSecs("invalid"), 0);

  assert.equal(formatMeetingDurationVi(45), "45 giây");
  assert.equal(formatMeetingDurationVi(2538), "42 phút 18 giây");
  assert.equal(formatMeetingDurationVi(3720), "1 giờ 2 phút");

  assert.equal(detectMeetingSourceKind("tab", "Google Meet (1 Tab)"), "meet");
  assert.equal(detectMeetingSourceKind("app", "Zoom Workplace"), "zoom");
  assert.equal(detectMeetingSourceKind("app", "Discord Voice"), "discord");
  assert.equal(detectMeetingSourceKind("tab", "msedge"), "edge");
  assert.equal(detectMeetingSourceKind("file", "recording.mp3"), "file");

  const html = buildMeetingNoteHtml({
    id: "m1",
    title: "Họp <script>alert(1)</script>",
    created_at_iso: "2027-01-01",
    duration_secs: 600,
    mode: "audio",
    source_kind: "tab",
    source_label: "Google Meet",
    media_path: null,
    detected_industry: "CNTT",
    industry_input: "",
    custom_instructions: "",
    note_summary: "Tóm tắt ngắn gọn.",
    key_decisions: ["Quyết định 1"],
    action_items: [{ title: "Làm Chương 3", owner: "Bạn", due_date: "2027-01-03", priority: "P1" }],
    detailed_topics: [],
    transcript: [],
    provider_used: "gemini",
  });
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(html.includes("CNTT (AI tự nhận)"));
  assert.ok(html.includes("Làm Chương 3"));
});
