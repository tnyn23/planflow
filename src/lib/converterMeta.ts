// Cau hinh dinh dang chuyen doi day du 4 nhom (kieu Filee): Tai lieu, Anh/HEIC, Video, Am thanh
export interface TargetOption {
  to: string;
  label: string;
  sub?: string;
  engine: string;
  kind: "office" | "rust" | "media";
}

export function formatTargetLabel(opt: TargetOption): string {
  return opt.sub ? `${opt.label} ${opt.sub}` : opt.label;
}

export const EXT_COLOR: Record<string, string> = {
  // Tai lieu
  docx: "#2b63d9",
  doc: "#2b63d9",
  xlsx: "#2f9e66",
  xls: "#2f9e66",
  ods: "#2f9e66",
  csv: "#119c72",
  pptx: "#d96b27",
  ppt: "#d96b27",
  pdf: "#d94a55",
  md: "#6e675b",
  txt: "#6e675b",
  html: "#e06c2c",
  epub: "#5d738c",
  json: "#a67c00",
  // Anh
  png: "#7c3aed",
  jpg: "#0090ff",
  jpeg: "#0090ff",
  webp: "#0ea5e9",
  heic: "#c026d3",
  heif: "#c026d3",
  bmp: "#64748b",
  ico: "#4f46e5",
  tiff: "#0d9488",
  tif: "#0d9488",
  gif: "#ec4899",
  // Video
  mov: "#9333ea",
  mp4: "#7c3aed",
  mkv: "#6d28d9",
  avi: "#5b21b6",
  webm: "#8b5cf6",
  m4v: "#7c3aed",
  wmv: "#6366f1",
  flv: "#a855f7",
  // Am thanh
  mp3: "#0891b2",
  wav: "#0284c7",
  m4a: "#0369a1",
  flac: "#0e7490",
  ogg: "#155e75",
  aac: "#0284c7",
  wma: "#0891b2",
};

function imageTargetsFor(ext: string): TargetOption[] {
  const normalized = ext === "jpeg" ? "jpg" : ext === "tif" ? "tiff" : ext;
  const isHeic = normalized === "heic" || normalized === "heif";
  const engine = isHeic ? "FFmpeg + Rust" : "Rust image";
  const kind: TargetOption["kind"] = isHeic ? "media" : "rust";
  const all: TargetOption[] = [
    { to: "png", label: "PNG", engine, kind },
    { to: "jpg", label: "JPG", engine, kind },
    { to: "jpg70", label: "JPG", sub: "70%", engine, kind },
    { to: "webp", label: "WEBP", engine, kind },
    { to: "pdf", label: "PDF", engine: isHeic ? "FFmpeg + PDF" : "Rust image-pdf", kind },
    { to: "tiff", label: "TIFF", engine, kind },
    { to: "bmp", label: "BMP", engine, kind },
    { to: "ico", label: "ICO", engine, kind },
    { to: "gif", label: "GIF", engine, kind },
  ];
  return all.filter((o) => o.to !== normalized).slice(0, 8);
}

function videoTargetsFor(ext: string): TargetOption[] {
  const all: TargetOption[] = [
    { to: "mp4", label: "MP4", engine: "FFmpeg", kind: "media" },
    { to: "mp4_720p", label: "MP4", sub: "720p", engine: "FFmpeg", kind: "media" },
    { to: "webm", label: "WEBM", engine: "FFmpeg", kind: "media" },
    { to: "mov", label: "MOV", engine: "FFmpeg", kind: "media" },
    { to: "gif", label: "GIF", engine: "FFmpeg", kind: "media" },
    { to: "mp3", label: "MP3", engine: "FFmpeg", kind: "media" },
    { to: "mkv", label: "MKV", engine: "FFmpeg", kind: "media" },
    { to: "avi", label: "AVI", engine: "FFmpeg", kind: "media" },
  ];
  return all.filter((o) => o.to !== ext).slice(0, 7);
}

function audioTargetsFor(ext: string): TargetOption[] {
  const all: TargetOption[] = [
    { to: "mp3", label: "MP3", engine: "FFmpeg", kind: "media" },
    { to: "wav", label: "WAV", engine: "FFmpeg", kind: "media" },
    { to: "m4a", label: "M4A", engine: "FFmpeg", kind: "media" },
    { to: "ogg", label: "OGG", engine: "FFmpeg", kind: "media" },
    { to: "flac", label: "FLAC", engine: "FFmpeg", kind: "media" },
  ];
  return all.filter((o) => o.to !== ext);
}

export const CONVERSION_MAP: Record<string, TargetOption[]> = {
  // Tai lieu
  docx: [
    { to: "pdf", label: "PDF", engine: "MS Word 16", kind: "office" },
    { to: "html", label: "HTML", engine: "Rust html-native", kind: "rust" },
    { to: "txt", label: "TXT", engine: "Rust Native", kind: "rust" },
    { to: "epub", label: "EPUB", engine: "Rust epub-native", kind: "rust" },
    { to: "md", label: "MD", engine: "Rust Native", kind: "rust" },
  ],
  doc: [
    { to: "pdf", label: "PDF", engine: "MS Word 16", kind: "office" },
    { to: "docx", label: "DOCX", engine: "MS Word 16", kind: "office" },
  ],
  xlsx: [
    { to: "pdf", label: "PDF", engine: "MS Excel 16", kind: "office" },
    { to: "csv", label: "CSV", engine: "Rust calamine", kind: "rust" },
    { to: "html", label: "HTML", engine: "Rust table-html", kind: "rust" },
    { to: "json", label: "JSON", engine: "Rust table-json", kind: "rust" },
  ],
  xls: [
    { to: "pdf", label: "PDF", engine: "MS Excel 16", kind: "office" },
    { to: "xlsx", label: "XLSX", engine: "MS Excel 16", kind: "office" },
    { to: "csv", label: "CSV", engine: "Rust calamine", kind: "rust" },
    { to: "json", label: "JSON", engine: "Rust table-json", kind: "rust" },
  ],
  ods: [
    { to: "csv", label: "CSV", engine: "Rust calamine", kind: "rust" },
    { to: "html", label: "HTML", engine: "Rust table-html", kind: "rust" },
    { to: "json", label: "JSON", engine: "Rust table-json", kind: "rust" },
  ],
  csv: [
    { to: "xlsx", label: "XLSX", engine: "Rust xlsxwriter", kind: "rust" },
    { to: "html", label: "HTML", engine: "Rust table-html", kind: "rust" },
    { to: "json", label: "JSON", engine: "Rust table-json", kind: "rust" },
  ],
  pptx: [{ to: "pdf", label: "PDF", engine: "MS PowerPoint 16", kind: "office" }],
  ppt: [{ to: "pdf", label: "PDF", engine: "MS PowerPoint 16", kind: "office" }],
  md: [
    { to: "docx", label: "DOCX", engine: "Rust docx-native", kind: "rust" },
    { to: "pdf", label: "PDF", engine: "MS Word 16", kind: "office" },
    { to: "html", label: "HTML", engine: "Rust html-native", kind: "rust" },
    { to: "epub", label: "EPUB", engine: "Rust epub-native", kind: "rust" },
  ],
  txt: [
    { to: "docx", label: "DOCX", engine: "Rust docx-native", kind: "rust" },
    { to: "html", label: "HTML", engine: "Rust html-native", kind: "rust" },
    { to: "epub", label: "EPUB", engine: "Rust epub-native", kind: "rust" },
  ],
  pdf: [{ to: "docx", label: "DOCX", engine: "MS Word 16", kind: "office" }],
  // Anh
  png: imageTargetsFor("png"),
  jpg: imageTargetsFor("jpg"),
  jpeg: imageTargetsFor("jpeg"),
  webp: imageTargetsFor("webp"),
  heic: imageTargetsFor("heic"),
  heif: imageTargetsFor("heif"),
  bmp: imageTargetsFor("bmp"),
  ico: imageTargetsFor("ico"),
  tiff: imageTargetsFor("tiff"),
  tif: imageTargetsFor("tif"),
  gif: imageTargetsFor("gif"),
  // Video
  mov: videoTargetsFor("mov"),
  mp4: videoTargetsFor("mp4"),
  mkv: videoTargetsFor("mkv"),
  avi: videoTargetsFor("avi"),
  webm: videoTargetsFor("webm"),
  m4v: videoTargetsFor("m4v"),
  wmv: videoTargetsFor("wmv"),
  flv: videoTargetsFor("flv"),
  // Am thanh
  mp3: audioTargetsFor("mp3"),
  wav: audioTargetsFor("wav"),
  m4a: audioTargetsFor("m4a"),
  flac: audioTargetsFor("flac"),
  ogg: audioTargetsFor("ogg"),
  aac: audioTargetsFor("aac"),
  wma: audioTargetsFor("wma"),
};

export const DEFAULT_DONUT_TARGETS: TargetOption[] = [
  { to: "pdf", label: "PDF", engine: "MS Office / Rust", kind: "office" },
  { to: "docx", label: "DOCX", engine: "MS Word / Rust", kind: "rust" },
  { to: "png", label: "PNG", engine: "Rust image", kind: "rust" },
  { to: "mp4", label: "MP4", engine: "FFmpeg", kind: "media" },
  { to: "mp3", label: "MP3", engine: "FFmpeg", kind: "media" },
  { to: "csv", label: "CSV", engine: "Rust calamine", kind: "rust" },
];

export function getFileExt(name: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(name || "");
  return m ? m[1].toLowerCase() : "";
}

export function getBaseName(fullPath: string): string {
  return fullPath.split(/[\\/]/).pop() || fullPath;
}

// Tinh giao cac dinh dang dich chung hop le khi keo 1 hoac nhieu tep cung luc
export function computeCommonTargets(fileNames: string[]): TargetOption[] {
  if (fileNames.length === 0) return DEFAULT_DONUT_TARGETS;

  const firstOpts = CONVERSION_MAP[getFileExt(fileNames[0])] ?? [];
  if (firstOpts.length === 0) return [];

  if (fileNames.length === 1) return firstOpts;

  return firstOpts.filter((candidate) =>
    fileNames.slice(1).every((fn) => {
      const opts = CONVERSION_MAP[getFileExt(fn)] ?? [];
      return opts.some((o) => o.to === candidate.to);
    }),
  );
}

// Xac dinh lat cat tren Vong tron Donut tu toa do tuong doi (dx, dy) so voi tam; lat 0 nam o dinh 12 gio
export function pickDonutSlice(
  dx: number,
  dy: number,
  sliceCount: number,
  innerR = 52,
  outerR = 148,
): number | null {
  if (sliceCount <= 0) return null;
  const dist = Math.hypot(dx, dy);
  if (dist < innerR || dist > outerR) return null;

  const step = (2 * Math.PI) / sliceCount;
  // Dich goc de lat 0 nam doi xung quanh truc -90 do (dinh 12 gio)
  let angle = Math.atan2(dy, dx) + Math.PI / 2 + step / 2;
  angle = ((angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return Math.floor(angle / step) % sliceCount;
}

// Tach URL anh tu Clipboard (ho tro dan link truc tiep hoac Copy image tu HTML trinh duyet)
export function extractImageUrlFromClipboard(plainText: string, htmlText: string): string | null {
  const plain = (plainText || "").trim();
  if (/^https?:\/\/\S+$/i.test(plain)) {
    return plain;
  }
  const html = htmlText || "";
  const match = /<img\b[^>]*\bsrc=["'](https?:\/\/[^"']+)["']/i.exec(html);
  if (match?.[1]) {
    return match[1].replace(/&amp;/g, "&");
  }
  return null;
}

export type ConverterGroupId = "doc" | "img" | "vid" | "aud";

export interface ConverterGroupMeta {
  id: ConverterGroupId;
  label: string;
  sub: string;
  pickLabel: string;
  accept: string;
  slices: TargetOption[];
}

export const CONVERTER_GROUPS: ConverterGroupMeta[] = [
  {
    id: "doc",
    label: "Tài liệu",
    sub: "DOCX · XLSX · PPTX · PDF",
    pickLabel: "Chọn Tài liệu",
    accept: ".doc,.docx,.xls,.xlsx,.ods,.csv,.ppt,.pptx,.md,.txt,.pdf",
    slices: [
      { to: "pdf", label: "PDF", engine: "MS Office / Rust", kind: "office" },
      { to: "docx", label: "DOCX", engine: "MS Word / Rust", kind: "rust" },
      { to: "html", label: "HTML", engine: "Rust html-native", kind: "rust" },
      { to: "md", label: "MD", engine: "Rust Native", kind: "rust" },
      { to: "epub", label: "EPUB", engine: "Rust epub-native", kind: "rust" },
      { to: "txt", label: "TXT", engine: "Rust Native", kind: "rust" },
    ],
  },
  {
    id: "img",
    label: "Ảnh / HEIC",
    sub: "PNG · JPG · WEBP · ICO",
    pickLabel: "Chọn Ảnh / HEIC",
    accept: ".png,.jpg,.jpeg,.webp,.heic,.heif,.bmp,.ico,.tiff,.tif,.gif",
    slices: [
      { to: "png", label: "PNG", engine: "Rust image", kind: "rust" },
      { to: "jpg", label: "JPG", engine: "Rust image", kind: "rust" },
      { to: "jpg70", label: "JPG", sub: "70%", engine: "Rust image", kind: "rust" },
      { to: "webp", label: "WEBP", engine: "Rust image", kind: "rust" },
      { to: "ico", label: "ICO", engine: "Rust image", kind: "rust" },
      { to: "pdf", label: "PDF", engine: "Rust image-pdf", kind: "rust" },
    ],
  },
  {
    id: "vid",
    label: "Video",
    sub: "MP4 · MOV · GIF · 720p",
    pickLabel: "Chọn Video",
    accept: ".mov,.mp4,.mkv,.avi,.webm,.m4v,.wmv,.flv",
    slices: [
      { to: "mp4", label: "MP4", engine: "FFmpeg", kind: "media" },
      { to: "mp4_720p", label: "MP4", sub: "720p", engine: "FFmpeg", kind: "media" },
      { to: "webm", label: "WEBM", engine: "FFmpeg", kind: "media" },
      { to: "mov", label: "MOV", engine: "FFmpeg", kind: "media" },
      { to: "gif", label: "GIF", engine: "FFmpeg", kind: "media" },
      { to: "mp3", label: "MP3", engine: "FFmpeg", kind: "media" },
    ],
  },
  {
    id: "aud",
    label: "Âm thanh",
    sub: "MP3 · WAV · M4A · FLAC",
    pickLabel: "Chọn Âm thanh",
    accept: ".mp3,.wav,.m4a,.flac,.ogg,.aac,.wma",
    slices: [
      { to: "mp3", label: "MP3", engine: "FFmpeg", kind: "media" },
      { to: "wav", label: "WAV", engine: "FFmpeg", kind: "media" },
      { to: "m4a", label: "M4A", engine: "FFmpeg", kind: "media" },
      { to: "ogg", label: "OGG", engine: "FFmpeg", kind: "media" },
      { to: "flac", label: "FLAC", engine: "FFmpeg", kind: "media" },
    ],
  },
];

export const ALL_CONVERTER_ACCEPT = CONVERTER_GROUPS.map((g) => g.accept).join(",");

const IMAGE_EXTS = new Set([
  "png",
  "jpg",
  "jpeg",
  "webp",
  "heic",
  "heif",
  "bmp",
  "ico",
  "tiff",
  "tif",
  "gif",
]);
const VIDEO_EXTS = new Set(["mov", "mp4", "mkv", "avi", "webm", "m4v", "wmv", "flv"]);
const AUDIO_EXTS = new Set(["mp3", "wav", "m4a", "flac", "ogg", "aac", "wma"]);

export function detectConverterGroup(ext: string): ConverterGroupId {
  const normalized = (ext || "").toLowerCase().replace(/^\./, "");
  if (IMAGE_EXTS.has(normalized)) return "img";
  if (VIDEO_EXTS.has(normalized)) return "vid";
  if (AUDIO_EXTS.has(normalized)) return "aud";
  return "doc";
}

// Co tep thi lay giao dinh dang dich that; khi trong thi hien 6 lat mac dinh cua nhom dang chon
export function resolveDonutTargets(fileNames: string[], group: ConverterGroupId): TargetOption[] {
  if (fileNames.length > 0) return computeCommonTargets(fileNames);
  const found = CONVERTER_GROUPS.find((g) => g.id === group) ?? CONVERTER_GROUPS[0];
  return found.slices;
}
