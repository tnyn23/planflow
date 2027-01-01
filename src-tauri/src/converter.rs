// Module chuyen doi dinh dang tai lieu & media cuc bo (Filee parity: Tai lieu, Anh/HEIC, Video, Am thanh)
use std::ffi::OsString;
use std::fs;
use std::io::{Cursor, Read, Write};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use base64::Engine;
use calamine::{open_workbook_auto_from_rs, Reader};
use image::codecs::jpeg::JpegEncoder;
use image::{DynamicImage, ImageFormat, Rgb, RgbImage};
use rust_xlsxwriter::{Format, Workbook};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use planflow_building_blocks_domain::{DomainError, DomainResult};

const MAX_EXTRACT_BYTES: usize = 20 * 1024 * 1024;
const MAX_DOCX_XML_BYTES: u64 = 10 * 1024 * 1024;
const MAX_CONVERT_BYTES: usize = 25 * 1024 * 1024;
const MAX_URL_IMAGE_BYTES: usize = 15 * 1024 * 1024;
const MAX_IMAGE_REDIRECTS: usize = 3;
const MAX_EXTRACT_CHARS: usize = 12_000;
const MAX_SHEETS: usize = 5;
const MAX_ROWS_PER_SHEET: usize = 80;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FetchedImageDto {
    pub file_name: String,
    pub ext: String,
    pub size_bytes: u64,
    pub base64_data: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConverterEnginesDto {
    pub ms_word: bool,
    pub ms_excel: bool,
    pub ms_powerpoint: bool,
    pub libreoffice: bool,
    pub ffmpeg: bool,
    pub rust_native: bool,
    pub output_dir: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtractedDocumentDto {
    pub file_name: String,
    pub format: String,
    pub plain_text: String,
    pub char_count: usize,
    pub truncated: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ConvertFileRequest {
    pub source_path: Option<String>,
    pub file_name: Option<String>,
    pub base64_data: Option<String>,
    pub target_format: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConvertFileResultDto {
    pub output_path: String,
    pub output_name: String,
    pub size_bytes: u64,
    pub engine_used: String,
    pub duration_ms: u64,
}

struct OfficePaths {
    word: Option<PathBuf>,
    excel: Option<PathBuf>,
    powerpoint: Option<PathBuf>,
    libreoffice: Option<PathBuf>,
    ffmpeg: Option<PathBuf>,
}

fn probe_ffmpeg_path() -> Option<PathBuf> {
    if let Some(p) = find_in_path("ffmpeg.exe").or_else(|| find_in_path("ffmpeg")) {
        return Some(p);
    }
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let winget_link = PathBuf::from(local_app_data)
            .join("Microsoft")
            .join("WinGet")
            .join("Links")
            .join("ffmpeg.exe");
        if winget_link.is_file() {
            return Some(winget_link);
        }
    }
    find_first_existing(&[
        r"C:\ffmpeg\bin\ffmpeg.exe",
        r"C:\Program Files\ffmpeg\bin\ffmpeg.exe",
    ])
}

fn find_first_existing(candidates: &[&str]) -> Option<PathBuf> {
    for raw in candidates {
        let p = PathBuf::from(raw);
        if p.is_file() {
            return Some(p);
        }
    }
    None
}

fn find_in_path(exe_name: &str) -> Option<PathBuf> {
    let path_var = std::env::var_os("PATH")?;
    for dir in std::env::split_paths(&path_var) {
        let full = dir.join(exe_name);
        if full.is_file() {
            return Some(full);
        }
    }
    None
}

fn probe_office_paths() -> OfficePaths {
    let word = find_first_existing(&[
        r"C:\Program Files (x86)\Microsoft Office\Root\Office16\WINWORD.EXE",
        r"C:\Program Files\Microsoft Office\Root\Office16\WINWORD.EXE",
        r"C:\Program Files (x86)\Microsoft Office\Office15\WINWORD.EXE",
        r"C:\Program Files\Microsoft Office\Office15\WINWORD.EXE",
    ])
    .or_else(|| find_in_path("WINWORD.EXE"));

    let excel = find_first_existing(&[
        r"C:\Program Files (x86)\Microsoft Office\Root\Office16\EXCEL.EXE",
        r"C:\Program Files\Microsoft Office\Root\Office16\EXCEL.EXE",
        r"C:\Program Files (x86)\Microsoft Office\Office15\EXCEL.EXE",
        r"C:\Program Files\Microsoft Office\Office15\EXCEL.EXE",
    ])
    .or_else(|| find_in_path("EXCEL.EXE"));

    let powerpoint = find_first_existing(&[
        r"C:\Program Files (x86)\Microsoft Office\Root\Office16\POWERPNT.EXE",
        r"C:\Program Files\Microsoft Office\Root\Office16\POWERPNT.EXE",
        r"C:\Program Files (x86)\Microsoft Office\Office15\POWERPNT.EXE",
        r"C:\Program Files\Microsoft Office\Office15\POWERPNT.EXE",
    ])
    .or_else(|| find_in_path("POWERPNT.EXE"));

    let libreoffice = find_first_existing(&[
        r"C:\Program Files\LibreOffice\program\soffice.exe",
        r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
    ])
    .or_else(|| find_in_path("soffice.exe"))
    .or_else(|| find_in_path("soffice"));

    let ffmpeg = probe_ffmpeg_path();

    OfficePaths {
        word,
        excel,
        powerpoint,
        libreoffice,
        ffmpeg,
    }
}

pub fn default_output_dir() -> PathBuf {
    if let Ok(profile) = std::env::var("USERPROFILE") {
        let docs = PathBuf::from(profile)
            .join("Documents")
            .join("PlanFlow-Converted");
        if fs::create_dir_all(&docs).is_ok() {
            return docs;
        }
    }
    let fallback = std::env::temp_dir().join("PlanFlow-Converted");
    let _ = fs::create_dir_all(&fallback);
    fallback
}

pub fn detect_engines() -> ConverterEnginesDto {
    let paths = probe_office_paths();
    ConverterEnginesDto {
        ms_word: paths.word.is_some(),
        ms_excel: paths.excel.is_some(),
        ms_powerpoint: paths.powerpoint.is_some(),
        libreoffice: paths.libreoffice.is_some(),
        ffmpeg: paths.ffmpeg.is_some(),
        rust_native: true,
        output_dir: default_output_dir().to_string_lossy().to_string(),
    }
}

fn resolve_output_stem_and_ext(stem: &str, target_format: &str) -> (String, String) {
    match target_format {
        "jpg70" => (format!("{stem}-70"), "jpg".to_string()),
        "mp4_720p" => (format!("{stem}-720p"), "mp4".to_string()),
        other => (stem.to_string(), other.to_string()),
    }
}

fn decode_base64_payload(raw: &str, max_bytes: usize) -> DomainResult<Vec<u8>> {
    let cleaned = raw
        .trim()
        .split_once(',')
        .map(|(_, data)| data)
        .unwrap_or(raw.trim());
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(cleaned)
        .map_err(|err| {
            DomainError::validation(
                "CONVERTER_INVALID_BASE64",
                format!("Du lieu tep khong hop le: {err}"),
            )
        })?;
    if bytes.is_empty() || bytes.len() > max_bytes {
        return Err(DomainError::validation(
            "CONVERTER_FILE_SIZE",
            format!(
                "Kich thuoc tep khong hop le (gioi han {} MB).",
                max_bytes / (1024 * 1024)
            ),
        ));
    }
    Ok(bytes)
}

fn sanitize_stem(raw: &str) -> String {
    let trimmed = raw.trim();
    let stem: String = trimmed
        .chars()
        .map(|c| {
            if matches!(
                c,
                '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|' | '\r' | '\n' | '\t'
            ) {
                '_'
            } else {
                c
            }
        })
        .collect();
    let cleaned = stem.trim().trim_matches('.');
    if cleaned.is_empty() {
        "tai-lieu".to_string()
    } else {
        cleaned.chars().take(96).collect()
    }
}

pub(crate) fn unique_output_path(dir: &Path, stem: &str, ext: &str) -> PathBuf {
    let safe_stem = sanitize_stem(stem);
    let safe_ext = ext.trim_start_matches('.').to_ascii_lowercase();
    let first = dir.join(format!("{safe_stem}.{safe_ext}"));
    if !first.exists() {
        return first;
    }
    for idx in 1..=999 {
        let candidate = dir.join(format!("{safe_stem}-{idx}.{safe_ext}"));
        if !candidate.exists() {
            return candidate;
        }
    }
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    dir.join(format!("{safe_stem}-{nanos}.{safe_ext}"))
}

fn file_ext_lower(path_or_name: &str) -> String {
    Path::new(path_or_name)
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default()
}

fn unescape_xml(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut chars = input.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '&' {
            let mut ent = String::new();
            let mut closed = false;
            for _ in 0..10 {
                let Some(&nc) = chars.peek() else {
                    break;
                };
                chars.next();
                if nc == ';' {
                    closed = true;
                    break;
                }
                ent.push(nc);
            }
            if closed {
                match ent.as_str() {
                    "amp" => out.push('&'),
                    "lt" => out.push('<'),
                    "gt" => out.push('>'),
                    "quot" => out.push('"'),
                    "apos" => out.push('\''),
                    other if other.starts_with("#x") => {
                        if let Ok(code) = u32::from_str_radix(&other[2..], 16) {
                            if let Some(ch) = char::from_u32(code) {
                                out.push(ch);
                            }
                        }
                    }
                    other if other.starts_with('#') => {
                        if let Ok(code) = other[1..].parse::<u32>() {
                            if let Some(ch) = char::from_u32(code) {
                                out.push(ch);
                            }
                        }
                    }
                    other => {
                        out.push('&');
                        out.push_str(other);
                        out.push(';');
                    }
                }
            } else {
                out.push('&');
                out.push_str(&ent);
            }
        } else {
            out.push(c);
        }
    }
    out
}

pub(crate) fn escape_xml(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for c in input.chars() {
        if (c as u32) < 0x20 && !matches!(c, '\t' | '\n' | '\r') {
            continue;
        }
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            _ => out.push(c),
        }
    }
    out
}

// Boc van ban thuan tu word/document.xml ben trong tep .docx (khong can thu vien ngoai nang)
pub fn extract_docx_text_from_bytes(bytes: &[u8]) -> DomainResult<String> {
    let cursor = Cursor::new(bytes);
    let mut archive = ZipArchive::new(cursor).map_err(|err| {
        DomainError::validation(
            "CONVERTER_DOCX_INVALID",
            format!("Khong mo duoc tep .docx: {err}"),
        )
    })?;
    let doc_xml = archive.by_name("word/document.xml").map_err(|err| {
        DomainError::validation(
            "CONVERTER_DOCX_MISSING_XML",
            format!("Tep .docx thieu word/document.xml: {err}"),
        )
    })?;
    let mut xml = String::new();
    doc_xml
        .take(MAX_DOCX_XML_BYTES + 1)
        .read_to_string(&mut xml)
        .map_err(|err| {
            DomainError::validation(
                "CONVERTER_DOCX_READ",
                format!("Khong doc duoc noi dung .docx: {err}"),
            )
        })?;
    if u64::try_from(xml.len()).unwrap_or(u64::MAX) > MAX_DOCX_XML_BYTES {
        return Err(DomainError::validation(
            "CONVERTER_DOCX_TOO_LARGE",
            "Noi dung word/document.xml vuot qua gioi han 10 MB.",
        ));
    }

    let mut out = String::new();
    let mut i = 0;
    let xml_bytes = xml.as_bytes();
    let mut in_text = false;

    while i < xml_bytes.len() {
        if xml_bytes[i] == b'<' {
            let Some(rel_end) = xml[i..].find('>') else {
                break;
            };
            let tag = &xml[i + 1..i + rel_end];
            if tag == "w:t" || tag.starts_with("w:t ") {
                in_text = true;
            } else if tag == "/w:t" {
                in_text = false;
            } else if tag == "w:tab/" || tag == "w:tab" {
                out.push('\t');
            } else if (tag == "w:br/" || tag == "w:br" || tag == "/w:p") && !out.ends_with('\n') {
                out.push('\n');
            }
            i += rel_end + 1;
        } else {
            let next_lt = xml[i..].find('<').map(|p| i + p).unwrap_or(xml.len());
            if in_text {
                out.push_str(&unescape_xml(&xml[i..next_lt]));
            }
            i = next_lt;
        }
    }

    let cleaned_lines: Vec<String> = out
        .lines()
        .map(str::trim_end)
        .filter(|l| !l.trim().is_empty())
        .map(ToOwned::to_owned)
        .collect();
    Ok(cleaned_lines.join("\n"))
}

// Doc noi dung bang tinh Excel (.xlsx/.xls/.ods) thanh bang van ban de AI tom tat hoac xuat CSV
pub fn extract_spreadsheet_text_from_bytes(bytes: &[u8]) -> DomainResult<String> {
    let mut wb = open_workbook_auto_from_rs(Cursor::new(bytes)).map_err(|err| {
        DomainError::validation(
            "CONVERTER_XLSX_INVALID",
            format!("Khong mo duoc bang tinh: {err}"),
        )
    })?;
    let sheet_names = wb.sheet_names();
    let mut sections = Vec::new();
    for name in sheet_names.into_iter().take(MAX_SHEETS) {
        if let Ok(range) = wb.worksheet_range(&name) {
            let mut lines = Vec::new();
            lines.push(format!("[Sheet: {name}]"));
            for row in range.rows().take(MAX_ROWS_PER_SHEET) {
                let cells: Vec<String> = row.iter().map(|c| c.to_string()).collect();
                if cells.iter().any(|c| !c.trim().is_empty()) {
                    lines.push(cells.join(" | "));
                }
            }
            sections.push(lines.join("\n"));
        }
    }
    Ok(sections.join("\n\n"))
}

fn truncate_utf8_chars(text: &str, max_chars: usize) -> (String, bool) {
    let count = text.chars().count();
    if count <= max_chars {
        return (text.to_string(), false);
    }
    let cut: String = text.chars().take(max_chars).collect();
    (cut, true)
}

pub fn extract_document_text(
    file_name: &str,
    base64_data: &str,
) -> DomainResult<ExtractedDocumentDto> {
    let bytes = decode_base64_payload(base64_data, MAX_EXTRACT_BYTES)?;
    let ext = file_ext_lower(file_name);
    let raw_text = match ext.as_str() {
        "docx" => extract_docx_text_from_bytes(&bytes)?,
        "xlsx" | "xls" | "ods" => extract_spreadsheet_text_from_bytes(&bytes)?,
        "csv" | "md" | "txt" => String::from_utf8_lossy(&bytes)
            .trim_start_matches('\u{FEFF}')
            .to_string(),
        _ => {
            return Err(DomainError::validation(
                "CONVERTER_EXTRACT_UNSUPPORTED",
                format!("Chua ho tro doc noi dung tu tep .{ext}."),
            ));
        }
    };

    let (plain_text, truncated) = truncate_utf8_chars(&raw_text, MAX_EXTRACT_CHARS);
    let char_count = plain_text.chars().count();
    Ok(ExtractedDocumentDto {
        file_name: file_name.to_string(),
        format: ext,
        plain_text,
        char_count,
        truncated,
    })
}

// Tao tep Word .docx chuan OOXML thuan Rust (giu UTF-8 tieng Viet va in dam tieu de)
fn build_docx_bytes(title: &str, plain_text: &str) -> DomainResult<Vec<u8>> {
    let content_types = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>"#;

    let root_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"#;

    let doc_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>"#;

    let mut body = String::new();
    let title_clean = title.trim();
    if !title_clean.is_empty() {
        body.push_str(&format!(
            r#"<w:p><w:pPr><w:spacing w:after="160"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:b/><w:sz w:val="32"/></w:rPr><w:t xml:space="preserve">{}</w:t></w:r></w:p>"#,
            escape_xml(title_clean)
        ));
    }

    for line in plain_text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            body.push_str("<w:p/>");
            continue;
        }
        let is_heading = trimmed.starts_with("I.")
            || trimmed.starts_with("II.")
            || trimmed.starts_with("III.")
            || trimmed.starts_with("IV.")
            || trimmed.starts_with('#');
        let display = trimmed.trim_start_matches('#').trim();
        let bold_xml = if is_heading { "<w:b/>" } else { "" };
        let size_val = if is_heading { "24" } else { "22" };
        body.push_str(&format!(
            r#"<w:p><w:pPr><w:spacing w:after="80"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>{bold_xml}<w:sz w:val="{size_val}"/></w:rPr><w:t xml:space="preserve">{}</w:t></w:r></w:p>"#,
            escape_xml(display)
        ));
    }

    let document_xml = format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    {body}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>"#
    );

    let mut buf = Cursor::new(Vec::new());
    {
        let mut zip = ZipWriter::new(&mut buf);
        let opts =
            SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
        for (name, content) in [
            ("[Content_Types].xml", content_types),
            ("_rels/.rels", root_rels),
            ("word/_rels/document.xml.rels", doc_rels),
            ("word/document.xml", document_xml.as_str()),
        ] {
            zip.start_file(name, opts).map_err(|err| {
                DomainError::unexpected("DOCX_ZIP_ENTRY", format!("Tao entry .docx loi: {err}"))
            })?;
            zip.write_all(content.as_bytes()).map_err(|err| {
                DomainError::unexpected("DOCX_ZIP_WRITE", format!("Ghi noi dung .docx loi: {err}"))
            })?;
        }
        zip.finish().map_err(|err| {
            DomainError::unexpected("DOCX_ZIP_FINISH", format!("Hoan tat .docx loi: {err}"))
        })?;
    }
    Ok(buf.into_inner())
}

pub fn export_note_to_docx(title: &str, plain_text: &str) -> DomainResult<ConvertFileResultDto> {
    let started = Instant::now();
    let dir = default_output_dir();
    let out_path = unique_output_path(&dir, title, "docx");
    let bytes = build_docx_bytes(title, plain_text)?;
    fs::write(&out_path, &bytes).map_err(|err| {
        DomainError::unexpected("DOCX_SAVE_FAILED", format!("Khong luu duoc .docx: {err}"))
    })?;
    Ok(ConvertFileResultDto {
        output_name: out_path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "note.docx".to_string()),
        output_path: out_path.to_string_lossy().to_string(),
        size_bytes: u64::try_from(bytes.len()).unwrap_or(0),
        engine_used: "Rust docx-native".to_string(),
        duration_ms: u64::try_from(started.elapsed().as_millis()).unwrap_or(0),
    })
}

pub fn export_tasks_to_xlsx(
    title: &str,
    rows: &[Vec<String>],
) -> DomainResult<ConvertFileResultDto> {
    let started = Instant::now();
    let dir = default_output_dir();
    let out_path = unique_output_path(&dir, title, "xlsx");
    write_xlsx_from_rows(&out_path, rows)?;
    let size_bytes = fs::metadata(&out_path).map(|m| m.len()).unwrap_or(0);
    Ok(ConvertFileResultDto {
        output_name: out_path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "tasks.xlsx".to_string()),
        output_path: out_path.to_string_lossy().to_string(),
        size_bytes,
        engine_used: "Rust rust_xlsxwriter".to_string(),
        duration_ms: u64::try_from(started.elapsed().as_millis()).unwrap_or(0),
    })
}

fn write_xlsx_from_rows(out_path: &Path, rows: &[Vec<String>]) -> DomainResult<()> {
    let mut wb = Workbook::new();
    let ws = wb.add_worksheet();
    let bold = Format::new().set_bold();
    for (r_idx, row) in rows.iter().enumerate() {
        let r_u32 = u32::try_from(r_idx).unwrap_or(0);
        for (c_idx, cell) in row.iter().enumerate() {
            let c_u16 = u16::try_from(c_idx).unwrap_or(0);
            let res = if r_idx == 0 {
                ws.write_string_with_format(r_u32, c_u16, cell, &bold)
            } else {
                ws.write_string(r_u32, c_u16, cell)
            };
            res.map_err(|err| {
                DomainError::unexpected("XLSX_WRITE_CELL", format!("Ghi o Excel loi: {err}"))
            })?;
        }
    }
    ws.autofit();
    wb.save(out_path).map_err(|err| {
        DomainError::unexpected("XLSX_SAVE_FAILED", format!("Khong luu duoc .xlsx: {err}"))
    })
}

fn csv_escape(cell: &str) -> String {
    if cell.contains([',', '"', '\n', '\r']) {
        format!("\"{}\"", cell.replace('"', "\"\""))
    } else {
        cell.to_string()
    }
}

fn parse_csv_rows(input: &str) -> Vec<Vec<String>> {
    let cleaned = input.trim_start_matches('\u{FEFF}');
    let mut rows = Vec::new();
    let mut row = Vec::new();
    let mut field = String::new();
    let mut in_quotes = false;
    let mut chars = cleaned.chars().peekable();

    while let Some(c) = chars.next() {
        if in_quotes {
            if c == '"' {
                if chars.peek() == Some(&'"') {
                    chars.next();
                    field.push('"');
                } else {
                    in_quotes = false;
                }
            } else {
                field.push(c);
            }
        } else {
            match c {
                '"' => in_quotes = true,
                ',' => {
                    row.push(std::mem::take(&mut field));
                }
                '\n' => {
                    row.push(std::mem::take(&mut field));
                    rows.push(std::mem::take(&mut row));
                }
                '\r' => {}
                _ => field.push(c),
            }
        }
    }
    if !field.is_empty() || !row.is_empty() {
        row.push(field);
        rows.push(row);
    }
    rows
}

fn extract_spreadsheet_rows(input_bytes: &[u8]) -> DomainResult<Vec<Vec<String>>> {
    let mut wb = open_workbook_auto_from_rs(Cursor::new(input_bytes)).map_err(|err| {
        DomainError::validation(
            "CONVERTER_XLSX_INVALID",
            format!("Khong mo duoc bang tinh: {err}"),
        )
    })?;
    let Some(first_sheet) = wb.sheet_names().into_iter().next() else {
        return Err(DomainError::validation(
            "CONVERTER_EMPTY_SHEET",
            "Tep bang tinh khong co trang du lieu nao.",
        ));
    };
    let range = wb.worksheet_range(&first_sheet).map_err(|err| {
        DomainError::validation("CONVERTER_SHEET_READ", format!("Loi doc sheet: {err}"))
    })?;
    Ok(range
        .rows()
        .map(|row| row.iter().map(|c| c.to_string()).collect())
        .collect())
}

fn convert_spreadsheet_to_csv(input_bytes: &[u8], out_path: &Path) -> DomainResult<()> {
    let rows = extract_spreadsheet_rows(input_bytes)?;
    let mut out = String::from("\u{FEFF}");
    for row in rows {
        let cols: Vec<String> = row.iter().map(|c| csv_escape(c)).collect();
        out.push_str(&cols.join(","));
        out.push_str("\r\n");
    }
    fs::write(out_path, out.as_bytes()).map_err(|err| {
        DomainError::unexpected("CSV_SAVE_FAILED", format!("Khong luu duoc .csv: {err}"))
    })
}

fn is_heading_line(trimmed: &str) -> bool {
    trimmed.starts_with("I.")
        || trimmed.starts_with("II.")
        || trimmed.starts_with("III.")
        || trimmed.starts_with("IV.")
        || trimmed.starts_with('#')
}

// Xuat HTML5 UTF-8 gon dep tu van ban thuan (docx/md/txt -> html)
fn build_html_from_text(title: &str, plain_text: &str) -> String {
    let safe_title = escape_xml(title.trim());
    let mut body = String::new();
    if !title.trim().is_empty() {
        body.push_str(&format!("  <h1>{safe_title}</h1>\n"));
    }
    for line in plain_text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        if is_heading_line(trimmed) {
            let display = escape_xml(trimmed.trim_start_matches('#').trim());
            body.push_str(&format!("  <h2>{display}</h2>\n"));
        } else {
            body.push_str(&format!("  <p>{}</p>\n", escape_xml(trimmed)));
        }
    }
    format!(
        "<!DOCTYPE html>\n<html lang=\"vi\">\n<head>\n  <meta charset=\"UTF-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n  <title>{safe_title}</title>\n  <style>body{{font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:780px;margin:2rem auto;padding:0 1.25rem;line-height:1.65;color:#1e1c1a}}h1,h2{{line-height:1.3}}p{{margin:.6rem 0}}</style>\n</head>\n<body>\n{body}</body>\n</html>\n"
    )
}

// Xuat bang tinh thanh HTML5 table UTF-8 sach se
fn build_html_from_table(title: &str, rows: &[Vec<String>]) -> String {
    let safe_title = escape_xml(title.trim());
    let mut table = String::new();
    if let Some((head, rest)) = rows.split_first() {
        table.push_str("  <thead><tr>");
        for cell in head {
            table.push_str(&format!("<th>{}</th>", escape_xml(cell)));
        }
        table.push_str("</tr></thead>\n  <tbody>\n");
        for row in rest {
            table.push_str("    <tr>");
            for cell in row {
                table.push_str(&format!("<td>{}</td>", escape_xml(cell)));
            }
            table.push_str("</tr>\n");
        }
        table.push_str("  </tbody>\n");
    }
    format!(
        "<!DOCTYPE html>\n<html lang=\"vi\">\n<head>\n  <meta charset=\"UTF-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n  <title>{safe_title}</title>\n  <style>body{{font-family:system-ui,-apple-system,'Segoe UI',sans-serif;margin:1.5rem;color:#1e1c1a}}table{{border-collapse:collapse;width:100%}}th,td{{border:1px solid #d8d3cb;padding:6px 10px;text-align:left;font-size:13px}}th{{background:#f3efe9;font-weight:700}}tr:nth-child(even) td{{background:#faf8f5}}</style>\n</head>\n<body>\n  <h1>{safe_title}</h1>\n  <table>\n{table}  </table>\n</body>\n</html>\n"
    )
}

// Chuyen hang dau lam khoa JSON de doi XLSX/ODS/CSV -> JSON
fn build_json_from_rows(rows: &[Vec<String>]) -> DomainResult<String> {
    let Some((header, data_rows)) = rows.split_first() else {
        return Ok("[]".to_string());
    };
    let keys: Vec<String> = header
        .iter()
        .enumerate()
        .map(|(idx, h)| {
            let trimmed = h.trim();
            if trimmed.is_empty() {
                format!("col_{}", idx + 1)
            } else {
                trimmed.to_string()
            }
        })
        .collect();

    let mut out = Vec::with_capacity(data_rows.len());
    for row in data_rows {
        if row.iter().all(|c| c.trim().is_empty()) {
            continue;
        }
        let mut obj = Map::new();
        for (idx, key) in keys.iter().enumerate() {
            let val = row.get(idx).cloned().unwrap_or_default();
            obj.insert(key.clone(), Value::String(val));
        }
        out.push(Value::Object(obj));
    }
    serde_json::to_string_pretty(&out).map_err(|err| {
        DomainError::unexpected("JSON_SERIALIZE_FAILED", format!("Xuat JSON loi: {err}"))
    })
}

// Dong goi EPUB chuan (mimetype stored dung dau tien + container.xml + content.opf + chapter1.xhtml)
fn build_epub_bytes(title: &str, plain_text: &str) -> DomainResult<Vec<u8>> {
    let safe_title = if title.trim().is_empty() {
        "Tai lieu PlanFlow".to_string()
    } else {
        escape_xml(title.trim())
    };
    let mut chapter_body = format!("<h1>{safe_title}</h1>\n");
    for line in plain_text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        if is_heading_line(trimmed) {
            let display = escape_xml(trimmed.trim_start_matches('#').trim());
            chapter_body.push_str(&format!("<h2>{display}</h2>\n"));
        } else {
            chapter_body.push_str(&format!("<p>{}</p>\n", escape_xml(trimmed)));
        }
    }

    let container_xml = r#"<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>"#;

    let content_opf = format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">urn:planflow:epub</dc:identifier>
    <dc:title>{safe_title}</dc:title>
    <dc:language>vi</dc:language>
  </metadata>
  <manifest>
    <item id="ch1" href="chapter1.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
  </spine>
</package>"#
    );

    let chapter_xhtml = format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="vi">
<head>
  <meta charset="UTF-8"/>
  <title>{safe_title}</title>
</head>
<body>
{chapter_body}</body>
</html>"#
    );

    let mut buf = Cursor::new(Vec::new());
    {
        let mut zip = ZipWriter::new(&mut buf);
        // Entry dau tien cua EPUB bat buoc la mimetype khong nen (Stored)
        let stored_opts =
            SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
        zip.start_file("mimetype", stored_opts).map_err(|err| {
            DomainError::unexpected("EPUB_ZIP_ENTRY", format!("Tao mimetype EPUB loi: {err}"))
        })?;
        zip.write_all(b"application/epub+zip").map_err(|err| {
            DomainError::unexpected("EPUB_ZIP_WRITE", format!("Ghi mimetype EPUB loi: {err}"))
        })?;

        let deflated_opts =
            SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        for (name, content) in [
            ("META-INF/container.xml", container_xml),
            ("OEBPS/content.opf", content_opf.as_str()),
            ("OEBPS/chapter1.xhtml", chapter_xhtml.as_str()),
        ] {
            zip.start_file(name, deflated_opts).map_err(|err| {
                DomainError::unexpected("EPUB_ZIP_ENTRY", format!("Tao entry EPUB loi: {err}"))
            })?;
            zip.write_all(content.as_bytes()).map_err(|err| {
                DomainError::unexpected("EPUB_ZIP_WRITE", format!("Ghi noi dung EPUB loi: {err}"))
            })?;
        }
        zip.finish().map_err(|err| {
            DomainError::unexpected("EPUB_ZIP_FINISH", format!("Hoan tat EPUB loi: {err}"))
        })?;
    }
    Ok(buf.into_inner())
}

// Tron kenh alpha len nen trang de chuyen PNG/WEBP trong suot sang JPG/PDF khong bi den nen
fn flatten_to_rgb8(img: &DynamicImage) -> RgbImage {
    let rgba = img.to_rgba8();
    let (w, h) = rgba.dimensions();
    let mut rgb = RgbImage::new(w, h);
    for (x, y, px) in rgba.enumerate_pixels() {
        let a = u32::from(px[3]);
        let inv = 255 - a;
        let r = ((u32::from(px[0]) * a + 255 * inv + 127) / 255) as u8;
        let g = ((u32::from(px[1]) * a + 255 * inv + 127) / 255) as u8;
        let b = ((u32::from(px[2]) * a + 255 * inv + 127) / 255) as u8;
        rgb.put_pixel(x, y, Rgb([r, g, b]));
    }
    rgb
}

fn encode_jpeg_bytes(img: &DynamicImage, quality: u8) -> DomainResult<Vec<u8>> {
    let rgb = flatten_to_rgb8(img);
    let mut buf = Vec::new();
    let mut encoder = JpegEncoder::new_with_quality(&mut buf, quality);
    encoder.encode_image(&rgb).map_err(|err| {
        DomainError::unexpected("IMAGE_JPEG_ENCODE", format!("Ma hoa JPEG loi: {err}"))
    })?;
    Ok(buf)
}

fn run_ffmpeg(ffmpeg: &Path, args: &[OsString]) -> DomainResult<()> {
    let mut cmd = Command::new(ffmpeg);
    cmd.args(args);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        // An cua so cmd khi goi ffmpeg tu GUI Tauri
        cmd.creation_flags(0x0800_0000);
    }
    let output = cmd.output().map_err(|err| {
        DomainError::unexpected(
            "FFMPEG_SPAWN_FAILED",
            format!("Khong goi duoc FFmpeg: {err}"),
        )
    })?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let tail: String = stderr
            .lines()
            .rev()
            .take(3)
            .collect::<Vec<_>>()
            .into_iter()
            .rev()
            .collect::<Vec<_>>()
            .join(" ");
        return Err(DomainError::unexpected(
            "FFMPEG_CONVERT_FAILED",
            format!("FFmpeg chuyen doi that bai: {tail}"),
        ));
    }
    Ok(())
}

fn is_image_ext(ext: &str) -> bool {
    matches!(
        ext,
        "png" | "jpg" | "jpeg" | "webp" | "bmp" | "ico" | "tiff" | "tif" | "gif" | "heic" | "heif"
    )
}

fn is_image_target(target: &str) -> bool {
    matches!(
        target,
        "png" | "jpg" | "jpg70" | "webp" | "bmp" | "ico" | "tiff" | "gif" | "pdf"
    )
}

fn is_video_ext(ext: &str) -> bool {
    matches!(
        ext,
        "mov" | "mp4" | "mkv" | "avi" | "webm" | "m4v" | "wmv" | "flv"
    )
}

fn is_video_target(target: &str) -> bool {
    matches!(
        target,
        "mp4" | "mp4_720p" | "webm" | "mov" | "mkv" | "avi" | "gif" | "mp3"
    )
}

fn is_audio_ext(ext: &str) -> bool {
    matches!(ext, "mp3" | "wav" | "m4a" | "flac" | "ogg" | "aac" | "wma")
}

fn is_audio_target(target: &str) -> bool {
    matches!(target, "mp3" | "wav" | "m4a" | "ogg" | "flac")
}

fn convert_image_file(
    from_ext: &str,
    input: &Path,
    out_path: &Path,
    target_fmt: &str,
    ffmpeg: Option<&Path>,
) -> DomainResult<String> {
    let (img, engine) = if matches!(from_ext, "heic" | "heif") {
        let Some(ffmpeg_path) = ffmpeg else {
            return Err(DomainError::validation(
                "CONVERTER_NO_FFMPEG",
                "May chua cai FFmpeg de chuyen doi Video/Am thanh/HEIC.",
            ));
        };
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let tmp_png = std::env::temp_dir().join(format!("planflow_heic_{nanos}.png"));
        let args = vec![
            OsString::from("-y"),
            OsString::from("-i"),
            input.as_os_str().to_os_string(),
            OsString::from("-frames:v"),
            OsString::from("1"),
            tmp_png.as_os_str().to_os_string(),
        ];
        let decode_res = run_ffmpeg(ffmpeg_path, &args).and_then(|()| {
            image::open(&tmp_png).map_err(|err| {
                DomainError::validation(
                    "CONVERTER_IMAGE_DECODE",
                    format!("Khong mo duoc anh HEIC sau giai ma: {err}"),
                )
            })
        });
        let _ = fs::remove_file(&tmp_png);
        (decode_res?, "FFmpeg + Rust image".to_string())
    } else {
        let opened = image::open(input).map_err(|err| {
            DomainError::validation(
                "CONVERTER_IMAGE_DECODE",
                format!("Khong mo duoc tep anh: {err}"),
            )
        })?;
        (opened, "Rust image".to_string())
    };

    match target_fmt {
        "jpg" => {
            let bytes = encode_jpeg_bytes(&img, 90)?;
            fs::write(out_path, bytes).map_err(|err| {
                DomainError::unexpected("IMAGE_SAVE", format!("Khong luu duoc anh JPG: {err}"))
            })?;
        }
        "jpg70" => {
            let bytes = encode_jpeg_bytes(&img, 70)?;
            fs::write(out_path, bytes).map_err(|err| {
                DomainError::unexpected("IMAGE_SAVE", format!("Khong luu duoc anh JPG 70%: {err}"))
            })?;
        }
        "pdf" => {
            let jpg_bytes = encode_jpeg_bytes(&img, 90)?;
            let pdf = wrap_jpeg_as_pdf(&jpg_bytes)?;
            fs::write(out_path, pdf).map_err(|err| {
                DomainError::unexpected("PDF_SAVE", format!("Khong luu duoc PDF: {err}"))
            })?;
            return Ok(if matches!(from_ext, "heic" | "heif") {
                "FFmpeg + Rust image-pdf".to_string()
            } else {
                "Rust image-pdf".to_string()
            });
        }
        "png" => img
            .save_with_format(out_path, ImageFormat::Png)
            .map_err(|err| {
                DomainError::unexpected("IMAGE_SAVE", format!("Khong luu duoc PNG: {err}"))
            })?,
        "webp" => img
            .save_with_format(out_path, ImageFormat::WebP)
            .map_err(|err| {
                DomainError::unexpected("IMAGE_SAVE", format!("Khong luu duoc WEBP: {err}"))
            })?,
        "bmp" => img
            .save_with_format(out_path, ImageFormat::Bmp)
            .map_err(|err| {
                DomainError::unexpected("IMAGE_SAVE", format!("Khong luu duoc BMP: {err}"))
            })?,
        "tiff" => img
            .save_with_format(out_path, ImageFormat::Tiff)
            .map_err(|err| {
                DomainError::unexpected("IMAGE_SAVE", format!("Khong luu duoc TIFF: {err}"))
            })?,
        "gif" => img
            .save_with_format(out_path, ImageFormat::Gif)
            .map_err(|err| {
                DomainError::unexpected("IMAGE_SAVE", format!("Khong luu duoc GIF: {err}"))
            })?,
        "ico" => img
            .thumbnail(256, 256)
            .save_with_format(out_path, ImageFormat::Ico)
            .map_err(|err| {
                DomainError::unexpected("IMAGE_SAVE", format!("Khong luu duoc ICO: {err}"))
            })?,
        _ => {
            return Err(DomainError::validation(
                "CONVERTER_UNSUPPORTED_PAIR",
                format!("Chua ho tro xuat anh sang .{target_fmt}."),
            ));
        }
    }
    Ok(engine)
}

fn convert_media_with_ffmpeg(
    ffmpeg: &Path,
    input: &Path,
    out_path: &Path,
    target_fmt: &str,
) -> DomainResult<String> {
    let mut args: Vec<OsString> = vec![
        OsString::from("-y"),
        OsString::from("-i"),
        input.as_os_str().to_os_string(),
    ];
    let codec_args: &[&str] = match target_fmt {
        "mp4" => &[
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "23",
            "-c:a",
            "aac",
            "-movflags",
            "+faststart",
        ],
        "mp4_720p" => &[
            "-vf",
            "scale=-2:720",
            "-c:v",
            "libx264",
            "-preset",
            "fast",
            "-crf",
            "24",
            "-c:a",
            "aac",
            "-movflags",
            "+faststart",
        ],
        "webm" => &[
            "-c:v",
            "libvpx-vp9",
            "-crf",
            "32",
            "-b:v",
            "0",
            "-c:a",
            "libopus",
        ],
        "mov" | "mkv" => &[
            "-c:v", "libx264", "-preset", "fast", "-crf", "23", "-c:a", "aac",
        ],
        "avi" => &["-c:v", "mpeg4", "-q:v", "5", "-c:a", "libmp3lame"],
        "gif" => &[
            "-vf",
            "fps=12,scale=480:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse",
        ],
        "mp3" => &["-vn", "-c:a", "libmp3lame", "-q:a", "2"],
        "wav" => &["-vn", "-c:a", "pcm_s16le"],
        "m4a" => &["-vn", "-c:a", "aac", "-b:a", "192k"],
        "ogg" => &["-vn", "-c:a", "libvorbis", "-q:a", "5"],
        "flac" => &["-vn", "-c:a", "flac"],
        _ => {
            return Err(DomainError::validation(
                "CONVERTER_UNSUPPORTED_PAIR",
                format!("Chua ho tro xuat media sang .{target_fmt}."),
            ));
        }
    };
    args.extend(codec_args.iter().map(OsString::from));
    args.push(out_path.as_os_str().to_os_string());
    run_ffmpeg(ffmpeg, &args)?;
    Ok("FFmpeg".to_string())
}

fn jpeg_dimensions(bytes: &[u8]) -> Option<(u32, u32)> {
    let mut i = 2;
    if bytes.len() < 4 || bytes[0] != 0xFF || bytes[1] != 0xD8 {
        return None;
    }
    while i + 9 < bytes.len() {
        if bytes[i] != 0xFF {
            i += 1;
            continue;
        }
        let marker = bytes[i + 1];
        if marker == 0xD8 || marker == 0xD9 {
            i += 2;
            continue;
        }
        let seg_len = usize::from(u16::from_be_bytes([bytes[i + 2], bytes[i + 3]]));
        if seg_len < 2 {
            return None;
        }
        if matches!(marker, 0xC0..=0xC2) && i + 8 < bytes.len() {
            let h = u32::from(u16::from_be_bytes([bytes[i + 5], bytes[i + 6]]));
            let w = u32::from(u16::from_be_bytes([bytes[i + 7], bytes[i + 8]]));
            if w > 0 && h > 0 {
                return Some((w, h));
            }
            return None;
        }
        i += 2 + seg_len;
    }
    None
}

// Dong goi anh JPEG thanh PDF 1.4 chuan thuan Rust (khong can MS Office)
fn wrap_jpeg_as_pdf(jpeg: &[u8]) -> DomainResult<Vec<u8>> {
    let (w, h) = jpeg_dimensions(jpeg).ok_or_else(|| {
        DomainError::validation(
            "CONVERTER_JPEG_INVALID",
            "Khong doc duoc kich thuoc anh JPEG.",
        )
    })?;
    let max_dim = 842.0_f64;
    let scale = (max_dim / f64::from(w.max(h))).min(1.0);
    let pw = (f64::from(w) * scale).round().max(1.0);
    let ph = (f64::from(h) * scale).round().max(1.0);

    let mut pdf = Vec::with_capacity(jpeg.len() + 1024);
    pdf.extend_from_slice(b"%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    let mut offsets = vec![0usize];

    let push_obj = |buf: &mut Vec<u8>, offs: &mut Vec<usize>, num: u32, data: &[u8]| {
        offs.push(buf.len());
        buf.extend_from_slice(format!("{num} 0 obj\n").as_bytes());
        buf.extend_from_slice(data);
        buf.extend_from_slice(b"\nendobj\n");
    };

    push_obj(
        &mut pdf,
        &mut offsets,
        1,
        b"<< /Type /Catalog /Pages 2 0 R >>",
    );
    push_obj(
        &mut pdf,
        &mut offsets,
        2,
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    );
    let page_obj = format!(
        "<< /Type /Page /Parent 2 0 R /Resources << /XObject << /Im0 4 0 R >> >> /MediaBox [0 0 {pw:.2} {ph:.2}] /Contents 5 0 R >>"
    );
    push_obj(&mut pdf, &mut offsets, 3, page_obj.as_bytes());

    offsets.push(pdf.len());
    pdf.extend_from_slice(
        format!(
            "4 0 obj\n<< /Type /XObject /Subtype /Image /Width {w} /Height {h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length {} >>\nstream\n",
            jpeg.len()
        )
        .as_bytes(),
    );
    pdf.extend_from_slice(jpeg);
    pdf.extend_from_slice(b"\nendstream\nendobj\n");

    let content = format!("q\n{pw:.2} 0 0 {ph:.2} 0 0 cm\n/Im0 Do\nQ\n");
    let content_obj = format!(
        "<< /Length {} >>\nstream\n{content}endstream",
        content.len()
    );
    push_obj(&mut pdf, &mut offsets, 5, content_obj.as_bytes());

    let xref_pos = pdf.len();
    pdf.extend_from_slice(format!("xref\n0 {}\n", offsets.len()).as_bytes());
    pdf.extend_from_slice(b"0000000000 65535 f \n");
    for off in offsets.iter().skip(1) {
        pdf.extend_from_slice(format!("{off:010} 00000 n \n").as_bytes());
    }
    pdf.extend_from_slice(
        format!(
            "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n",
            offsets.len()
        )
        .as_bytes(),
    );
    Ok(pdf)
}

#[cfg(target_os = "windows")]
fn run_powershell_env(script: &str, input: &Path, output: &Path) -> DomainResult<()> {
    use std::os::windows::process::CommandExt;
    let status = Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-Command",
            script,
        ])
        .env("PF_IN", input.as_os_str())
        .env("PF_OUT", output.as_os_str())
        .creation_flags(0x0800_0000)
        .output()
        .map_err(|err| {
            DomainError::unexpected(
                "OFFICE_SPAWN_FAILED",
                format!("Khong goi duoc Office: {err}"),
            )
        })?;
    if !status.status.success() {
        let stderr = String::from_utf8_lossy(&status.stderr);
        return Err(DomainError::unexpected(
            "OFFICE_CONVERT_FAILED",
            format!("Chuyen doi qua Windows that bai: {}", stderr.trim()),
        ));
    }
    if !output.exists() {
        return Err(DomainError::unexpected(
            "OFFICE_OUTPUT_MISSING",
            "Cong cu chuyen doi khong tao ra tep dau ra.",
        ));
    }
    Ok(())
}

#[cfg(target_os = "windows")]
fn convert_with_ms_office(
    kind: &str,
    input: &Path,
    output: &Path,
    to_ext: &str,
) -> DomainResult<String> {
    // Truyen duong dan qua bien moi truong PF_IN / PF_OUT de tranh moi loi ky tu dac biet & injection
    let (script, label) = match (kind, to_ext) {
        ("word", "pdf") => (
            "$ErrorActionPreference='Stop'; $w=New-Object -ComObject Word.Application; $w.Visible=$false; $w.DisplayAlerts=0; $d=$null; try { $d=$w.Documents.Open($env:PF_IN,$false,$true); $d.ExportAsFixedFormat($env:PF_OUT,17); } finally { if($d){$d.Close($false); [void][System.Runtime.Interopservices.Marshal]::ReleaseComObject($d)}; $w.Quit(); [void][System.Runtime.Interopservices.Marshal]::ReleaseComObject($w) }",
            "MS Word 16",
        ),
        ("word", "docx") => (
            "$ErrorActionPreference='Stop'; $w=New-Object -ComObject Word.Application; $w.Visible=$false; $w.DisplayAlerts=0; $d=$null; try { $d=$w.Documents.Open($env:PF_IN,$false,$true); $d.SaveAs2($env:PF_OUT,16); } finally { if($d){$d.Close($false); [void][System.Runtime.Interopservices.Marshal]::ReleaseComObject($d)}; $w.Quit(); [void][System.Runtime.Interopservices.Marshal]::ReleaseComObject($w) }",
            "MS Word 16",
        ),
        ("excel", "pdf") => (
            "$ErrorActionPreference='Stop'; $e=New-Object -ComObject Excel.Application; $e.Visible=$false; $e.DisplayAlerts=$false; $b=$null; try { $b=$e.Workbooks.Open($env:PF_IN,$false,$true); foreach($s in $b.Worksheets){ $s.PageSetup.Zoom=$false; $s.PageSetup.FitToPagesWide=1; $s.PageSetup.FitToPagesTall=$false }; $b.ExportAsFixedFormat(0,$env:PF_OUT); } finally { if($b){$b.Close($false); [void][System.Runtime.Interopservices.Marshal]::ReleaseComObject($b)}; $e.Quit(); [void][System.Runtime.Interopservices.Marshal]::ReleaseComObject($e) }",
            "MS Excel 16",
        ),
        ("excel", "xlsx") => (
            "$ErrorActionPreference='Stop'; $e=New-Object -ComObject Excel.Application; $e.Visible=$false; $e.DisplayAlerts=$false; $b=$null; try { $b=$e.Workbooks.Open($env:PF_IN,$false,$true); $b.SaveAs($env:PF_OUT,51); } finally { if($b){$b.Close($false); [void][System.Runtime.Interopservices.Marshal]::ReleaseComObject($b)}; $e.Quit(); [void][System.Runtime.Interopservices.Marshal]::ReleaseComObject($e) }",
            "MS Excel 16",
        ),
        ("ppt", "pdf") => (
            "$ErrorActionPreference='Stop'; $p=New-Object -ComObject PowerPoint.Application; $pr=$null; try { $pr=$p.Presentations.Open($env:PF_IN,$true,$false,$false); $pr.SaveAs($env:PF_OUT,32); } finally { if($pr){$pr.Close(); [void][System.Runtime.Interopservices.Marshal]::ReleaseComObject($pr)}; $p.Quit(); [void][System.Runtime.Interopservices.Marshal]::ReleaseComObject($p) }",
            "MS PowerPoint 16",
        ),
        _ => {
            return Err(DomainError::validation(
                "CONVERTER_UNSUPPORTED",
                "Cap dinh dang nay chua ho tro qua MS Office.",
            ));
        }
    };
    run_powershell_env(script, input, output)?;
    Ok(label.to_string())
}

fn convert_with_libreoffice(
    soffice: &Path,
    input: &Path,
    out_dir: &Path,
    to_ext: &str,
) -> DomainResult<PathBuf> {
    let mut cmd = Command::new(soffice);
    cmd.args(["--headless", "--convert-to", to_ext, "--outdir"])
        .arg(out_dir)
        .arg(input);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    let status = cmd.output().map_err(|err| {
        DomainError::unexpected(
            "LIBREOFFICE_SPAWN",
            format!("Khong goi duoc LibreOffice: {err}"),
        )
    })?;
    if !status.status.success() {
        return Err(DomainError::unexpected(
            "LIBREOFFICE_FAILED",
            "Chuyen doi qua LibreOffice that bai.",
        ));
    }
    let stem = input
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "output".to_string());
    Ok(out_dir.join(format!("{stem}.{to_ext}")))
}

pub fn convert_file(req: ConvertFileRequest) -> DomainResult<ConvertFileResultDto> {
    let started = Instant::now();
    let to_ext = req
        .target_format
        .trim()
        .trim_start_matches('.')
        .to_ascii_lowercase();

    let (input_path, temp_input, output_dir, stem) = if let Some(ref src) = req.source_path {
        let p = PathBuf::from(src.trim());
        if !p.is_file() {
            return Err(DomainError::not_found(
                "CONVERTER_SOURCE_MISSING",
                "Khong tim thay tep nguon tren may.",
            ));
        }
        let parent = p
            .parent()
            .map(Path::to_path_buf)
            .unwrap_or_else(default_output_dir);
        let stem = p
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "tai-lieu".to_string());
        (p, None, parent, stem)
    } else if let (Some(name), Some(b64)) = (req.file_name.as_deref(), req.base64_data.as_deref()) {
        let bytes = decode_base64_payload(b64, MAX_CONVERT_BYTES)?;
        let raw_ext = file_ext_lower(name);
        let ext: String = raw_ext
            .chars()
            .filter(|c| c.is_ascii_alphanumeric())
            .take(12)
            .collect();
        let safe_ext = if ext.is_empty() { "bin" } else { ext.as_str() };
        let stem = Path::new(name)
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "tai-lieu".to_string());
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let tmp = std::env::temp_dir().join(format!("planflow_in_{nanos}.{safe_ext}"));
        fs::write(&tmp, &bytes).map_err(|err| {
            DomainError::unexpected("CONVERTER_TEMP_WRITE", format!("Ghi tep tam loi: {err}"))
        })?;
        (tmp.clone(), Some(tmp), default_output_dir(), stem)
    } else {
        return Err(DomainError::validation(
            "CONVERTER_INPUT_EMPTY",
            "Can cung cap duong dan tep hoac du lieu tep.",
        ));
    };

    let from_ext = file_ext_lower(&input_path.to_string_lossy());
    let (out_stem, out_ext) = resolve_output_stem_and_ext(&stem, &to_ext);
    let out_path = unique_output_path(&output_dir, &out_stem, &out_ext);
    let paths = probe_office_paths();

    let result: DomainResult<String> = (|| match (from_ext.as_str(), to_ext.as_str()) {
        ("xlsx" | "xls" | "ods", "csv") => {
            let bytes = fs::read(&input_path).map_err(|err| {
                DomainError::unexpected("READ_INPUT", format!("Khong doc duoc tep: {err}"))
            })?;
            convert_spreadsheet_to_csv(&bytes, &out_path)?;
            Ok("Rust calamine".to_string())
        }
        ("xlsx" | "xls" | "ods" | "csv", "html") => {
            let rows = if from_ext == "csv" {
                let raw = fs::read_to_string(&input_path).map_err(|err| {
                    DomainError::unexpected("READ_INPUT", format!("Khong doc duoc CSV: {err}"))
                })?;
                parse_csv_rows(&raw)
            } else {
                let bytes = fs::read(&input_path).map_err(|err| {
                    DomainError::unexpected("READ_INPUT", format!("Khong doc duoc tep: {err}"))
                })?;
                extract_spreadsheet_rows(&bytes)?
            };
            let html = build_html_from_table(&stem, &rows);
            fs::write(&out_path, html.as_bytes()).map_err(|err| {
                DomainError::unexpected("HTML_SAVE", format!("Khong luu duoc HTML: {err}"))
            })?;
            Ok("Rust table-html".to_string())
        }
        ("xlsx" | "xls" | "ods" | "csv", "json") => {
            let rows = if from_ext == "csv" {
                let raw = fs::read_to_string(&input_path).map_err(|err| {
                    DomainError::unexpected("READ_INPUT", format!("Khong doc duoc CSV: {err}"))
                })?;
                parse_csv_rows(&raw)
            } else {
                let bytes = fs::read(&input_path).map_err(|err| {
                    DomainError::unexpected("READ_INPUT", format!("Khong doc duoc tep: {err}"))
                })?;
                extract_spreadsheet_rows(&bytes)?
            };
            let json = build_json_from_rows(&rows)?;
            fs::write(&out_path, json.as_bytes()).map_err(|err| {
                DomainError::unexpected("JSON_SAVE", format!("Khong luu duoc JSON: {err}"))
            })?;
            Ok("Rust table-json".to_string())
        }
        ("csv", "xlsx") => {
            let raw = fs::read_to_string(&input_path).map_err(|err| {
                DomainError::unexpected("READ_INPUT", format!("Khong doc duoc CSV: {err}"))
            })?;
            let rows = parse_csv_rows(&raw);
            write_xlsx_from_rows(&out_path, &rows)?;
            Ok("Rust rust_xlsxwriter".to_string())
        }
        ("md" | "txt", "docx") => {
            let raw = fs::read_to_string(&input_path).map_err(|err| {
                DomainError::unexpected("READ_INPUT", format!("Khong doc duoc van ban: {err}"))
            })?;
            let bytes = build_docx_bytes(&stem, &raw)?;
            fs::write(&out_path, bytes).map_err(|err| {
                DomainError::unexpected("DOCX_SAVE", format!("Khong luu duoc .docx: {err}"))
            })?;
            Ok("Rust docx-native".to_string())
        }
        ("docx", "md" | "txt") => {
            let bytes = fs::read(&input_path).map_err(|err| {
                DomainError::unexpected("READ_INPUT", format!("Khong doc duoc .docx: {err}"))
            })?;
            let text = extract_docx_text_from_bytes(&bytes)?;
            fs::write(&out_path, text.as_bytes()).map_err(|err| {
                DomainError::unexpected("TEXT_SAVE", format!("Khong luu duoc tep: {err}"))
            })?;
            Ok("Rust docx-native".to_string())
        }
        ("docx" | "md" | "txt", "html") => {
            let text = if from_ext == "docx" {
                let bytes = fs::read(&input_path).map_err(|err| {
                    DomainError::unexpected("READ_INPUT", format!("Khong doc duoc .docx: {err}"))
                })?;
                extract_docx_text_from_bytes(&bytes)?
            } else {
                fs::read_to_string(&input_path).map_err(|err| {
                    DomainError::unexpected("READ_INPUT", format!("Khong doc duoc van ban: {err}"))
                })?
            };
            let html = build_html_from_text(&stem, &text);
            fs::write(&out_path, html.as_bytes()).map_err(|err| {
                DomainError::unexpected("HTML_SAVE", format!("Khong luu duoc HTML: {err}"))
            })?;
            Ok("Rust html-native".to_string())
        }
        ("docx" | "md" | "txt", "epub") => {
            let text = if from_ext == "docx" {
                let bytes = fs::read(&input_path).map_err(|err| {
                    DomainError::unexpected("READ_INPUT", format!("Khong doc duoc .docx: {err}"))
                })?;
                extract_docx_text_from_bytes(&bytes)?
            } else {
                fs::read_to_string(&input_path).map_err(|err| {
                    DomainError::unexpected("READ_INPUT", format!("Khong doc duoc van ban: {err}"))
                })?
            };
            let epub = build_epub_bytes(&stem, &text)?;
            fs::write(&out_path, epub).map_err(|err| {
                DomainError::unexpected("EPUB_SAVE", format!("Khong luu duoc EPUB: {err}"))
            })?;
            Ok("Rust epub-native".to_string())
        }
        (src, dst) if is_image_ext(src) && is_image_target(dst) => {
            convert_image_file(src, &input_path, &out_path, dst, paths.ffmpeg.as_deref())
        }
        (src, dst) if is_video_ext(src) && is_video_target(dst) => {
            let Some(ref ffmpeg_path) = paths.ffmpeg else {
                return Err(DomainError::validation(
                    "CONVERTER_NO_FFMPEG",
                    "May chua cai FFmpeg de chuyen doi Video/Am thanh/HEIC.",
                ));
            };
            convert_media_with_ffmpeg(ffmpeg_path, &input_path, &out_path, dst)
        }
        (src, dst) if is_audio_ext(src) && is_audio_target(dst) => {
            let Some(ref ffmpeg_path) = paths.ffmpeg else {
                return Err(DomainError::validation(
                    "CONVERTER_NO_FFMPEG",
                    "May chua cai FFmpeg de chuyen doi Video/Am thanh/HEIC.",
                ));
            };
            convert_media_with_ffmpeg(ffmpeg_path, &input_path, &out_path, dst)
        }
        #[cfg(target_os = "windows")]
        ("doc" | "docx" | "md" | "pdf", "pdf")
        | ("doc" | "pdf", "docx")
        | ("xls" | "xlsx", "pdf")
        | ("xls", "xlsx")
        | ("ppt" | "pptx", "pdf") => {
            let (office_kind, has_ms) = match from_ext.as_str() {
                "xls" | "xlsx" => ("excel", paths.excel.is_some()),
                "ppt" | "pptx" => ("ppt", paths.powerpoint.is_some()),
                _ => ("word", paths.word.is_some()),
            };
            if has_ms {
                convert_with_ms_office(office_kind, &input_path, &out_path, &to_ext)
            } else if let Some(ref soffice) = paths.libreoffice {
                let created = convert_with_libreoffice(soffice, &input_path, &output_dir, &to_ext)?;
                if created != out_path && created.exists() {
                    let _ = fs::rename(&created, &out_path);
                }
                Ok("LibreOffice Headless".to_string())
            } else {
                Err(DomainError::validation(
                    "CONVERTER_NO_OFFICE",
                    "May chua co Microsoft Office hoac LibreOffice de xuat dinh dang nay.",
                ))
            }
        }
        _ => {
            if let Some(ref soffice) = paths.libreoffice {
                let created = convert_with_libreoffice(soffice, &input_path, &output_dir, &to_ext)?;
                if created != out_path && created.exists() {
                    let _ = fs::rename(&created, &out_path);
                }
                Ok("LibreOffice Headless".to_string())
            } else {
                Err(DomainError::validation(
                    "CONVERTER_UNSUPPORTED_PAIR",
                    format!("Chua ho tro chuyen doi .{from_ext} -> .{to_ext}."),
                ))
            }
        }
    })();

    if let Some(tmp) = temp_input {
        let _ = fs::remove_file(tmp);
    }

    let engine_used = result?;
    let size_bytes = fs::metadata(&out_path).map(|m| m.len()).unwrap_or(0);
    Ok(ConvertFileResultDto {
        output_name: out_path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| format!("{stem}.{to_ext}")),
        output_path: out_path.to_string_lossy().to_string(),
        size_bytes,
        engine_used,
        duration_ms: u64::try_from(started.elapsed().as_millis()).unwrap_or(0),
    })
}

// Nhan dien duoi anh tu Content-Type, magic bytes (ho tro CDN khong duoi) va cuoi cung tu URL
fn detect_image_ext_from_response(
    content_type: &str,
    url: &str,
    bytes: &[u8],
) -> Option<&'static str> {
    let mime = content_type
        .split(';')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase();
    let by_mime = match mime.as_str() {
        "image/png" => Some("png"),
        "image/jpeg" | "image/jpg" => Some("jpg"),
        "image/webp" => Some("webp"),
        "image/gif" => Some("gif"),
        "image/bmp" | "image/x-ms-bmp" => Some("bmp"),
        "image/tiff" => Some("tiff"),
        "image/heic" | "image/heif" => Some("heic"),
        "image/x-icon" | "image/vnd.microsoft.icon" => Some("ico"),
        _ => None,
    };
    if by_mime.is_some() {
        return by_mime;
    }

    if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]) {
        return Some("png");
    }
    if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        return Some("jpg");
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some("webp");
    }
    if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        return Some("gif");
    }
    if bytes.starts_with(b"BM") {
        return Some("bmp");
    }
    if bytes.len() >= 12
        && &bytes[4..8] == b"ftyp"
        && matches!(
            &bytes[8..12],
            b"heic" | b"heix" | b"hevc" | b"hevx" | b"mif1" | b"msf1"
        )
    {
        return Some("heic");
    }
    if bytes.starts_with(b"II*\0") || bytes.starts_with(b"MM\0*") {
        return Some("tiff");
    }
    if bytes.starts_with(&[0x00, 0x00, 0x01, 0x00]) {
        return Some("ico");
    }

    // Chi dung fallback URL khi Content-Type khong bao ro la van ban/HTML
    if mime.starts_with("text/") || mime.contains("html") || mime.contains("json") {
        return None;
    }
    let url_no_query = url.split(['?', '#']).next().unwrap_or(url);
    let last_seg = url_no_query.rsplit('/').next().unwrap_or("");
    match file_ext_lower(last_seg).as_str() {
        "png" => Some("png"),
        "jpg" | "jpeg" => Some("jpg"),
        "webp" => Some("webp"),
        "gif" => Some("gif"),
        "bmp" => Some("bmp"),
        "tiff" | "tif" => Some("tiff"),
        "heic" | "heif" => Some("heic"),
        "ico" => Some("ico"),
        _ => None,
    }
}

// Chan dia chi IP noi bo, loopback, link-local, CGNAT de chong SSRF
fn is_public_ip(ip: std::net::IpAddr) -> bool {
    match ip {
        std::net::IpAddr::V4(v4) => {
            let o = v4.octets();
            let is_private = o[0] == 10
                || (o[0] == 172 && (16..=31).contains(&o[1]))
                || (o[0] == 192 && o[1] == 168);
            let is_cgnat = o[0] == 100 && (64..=127).contains(&o[1]);
            !v4.is_loopback()
                && !v4.is_link_local()
                && !v4.is_broadcast()
                && !v4.is_multicast()
                && !v4.is_unspecified()
                && !is_private
                && !is_cgnat
                && o[0] != 0
        }
        std::net::IpAddr::V6(v6) => {
            if let Some(mapped) = v6.to_ipv4_mapped() {
                return is_public_ip(std::net::IpAddr::V4(mapped));
            }
            let seg0 = v6.segments()[0];
            let is_unique_local = (seg0 & 0xfe00) == 0xfc00;
            let is_link_local = (seg0 & 0xffc0) == 0xfe80;
            !v6.is_loopback()
                && !v6.is_multicast()
                && !v6.is_unspecified()
                && !is_unique_local
                && !is_link_local
        }
    }
}

fn parse_url_host_port(trimmed: &str) -> DomainResult<(String, u16)> {
    let lower = trimmed.to_ascii_lowercase();
    let (scheme_len, default_port) = if lower.starts_with("https://") {
        (8, 443)
    } else if lower.starts_with("http://") {
        (7, 80)
    } else {
        return Err(DomainError::validation(
            "CONVERTER_URL_INVALID",
            "Duong dan anh phai bat dau bang http:// hoac https://.",
        ));
    };

    let rest = &trimmed[scheme_len..];
    let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
    if authority.is_empty() || authority.contains('@') {
        return Err(DomainError::validation(
            "CONVERTER_URL_INVALID",
            "Duong dan anh khong hop le.",
        ));
    }

    if let Some(after_bracket) = authority.strip_prefix('[') {
        let Some((host, tail)) = after_bracket.split_once(']') else {
            return Err(DomainError::validation(
                "CONVERTER_URL_INVALID",
                "Dia chi IPv6 trong URL khong hop le.",
            ));
        };
        let port = if let Some(p_str) = tail.strip_prefix(':') {
            p_str.parse::<u16>().map_err(|_| {
                DomainError::validation("CONVERTER_URL_INVALID", "Cong URL khong hop le.")
            })?
        } else if tail.is_empty() {
            default_port
        } else {
            return Err(DomainError::validation(
                "CONVERTER_URL_INVALID",
                "Duong dan anh khong hop le.",
            ));
        };
        return Ok((host.to_string(), port));
    }

    let (host, port) = match authority.rsplit_once(':') {
        Some((h, p_str)) if !h.is_empty() => {
            let p = p_str.parse::<u16>().map_err(|_| {
                DomainError::validation("CONVERTER_URL_INVALID", "Cong URL khong hop le.")
            })?;
            (h, p)
        }
        _ => (authority, default_port),
    };
    Ok((host.to_ascii_lowercase(), port))
}

fn validate_image_url_syntax(raw_url: &str) -> DomainResult<(String, String, u16)> {
    let trimmed = raw_url.trim();
    if trimmed.is_empty()
        || trimmed.len() > 2048
        || trimmed.chars().any(|c| c.is_whitespace() || c.is_control())
    {
        return Err(DomainError::validation(
            "CONVERTER_URL_INVALID",
            "Duong dan anh khong hop le.",
        ));
    }
    let (host, port) = parse_url_host_port(trimmed)?;
    if host == "localhost"
        || host.ends_with(".localhost")
        || host.ends_with(".local")
        || host.ends_with(".internal")
    {
        return Err(DomainError::validation(
            "CONVERTER_URL_BLOCKED",
            "Khong cho phep tai anh tu dia chi mang noi bo.",
        ));
    }
    if let Ok(ip) = host.parse::<std::net::IpAddr>() {
        if !is_public_ip(ip) {
            return Err(DomainError::validation(
                "CONVERTER_URL_BLOCKED",
                "Khong cho phep tai anh tu dia chi IP noi bo.",
            ));
        }
    }
    Ok((trimmed.to_string(), host, port))
}

fn resolve_and_verify_public_host(host: &str, port: u16) -> DomainResult<()> {
    use std::net::ToSocketAddrs;
    let addrs: Vec<std::net::SocketAddr> = (host, port)
        .to_socket_addrs()
        .map_err(|err| {
            DomainError::unexpected(
                "CONVERTER_URL_DNS_FAILED",
                format!("Khong phan giai duoc ten mien anh: {err}"),
            )
        })?
        .collect();
    if addrs.is_empty() || addrs.iter().any(|addr| !is_public_ip(addr.ip())) {
        return Err(DomainError::validation(
            "CONVERTER_URL_BLOCKED",
            "Khong cho phep tai anh tu dia chi IP noi bo.",
        ));
    }
    Ok(())
}

fn resolve_redirect_url(current_url: &str, location: &str) -> DomainResult<String> {
    let loc = location.trim();
    let lower = loc.to_ascii_lowercase();
    if lower.starts_with("http://") || lower.starts_with("https://") {
        return Ok(loc.to_string());
    }
    if loc.starts_with('/') {
        let scheme_end = if current_url.to_ascii_lowercase().starts_with("https://") {
            8
        } else {
            7
        };
        let rest = &current_url[scheme_end..];
        let origin_end = rest
            .find(['/', '?', '#'])
            .map(|i| scheme_end + i)
            .unwrap_or(current_url.len());
        return Ok(format!("{}{loc}", &current_url[..origin_end]));
    }
    Err(DomainError::validation(
        "CONVERTER_URL_INVALID",
        "Duong dan chuyen huong anh khong hop le.",
    ))
}

pub fn fetch_image_from_url(raw_url: &str) -> DomainResult<FetchedImageDto> {
    let (mut current_url, mut host, mut port) = validate_image_url_syntax(raw_url)?;
    resolve_and_verify_public_host(&host, port)?;

    let agent = ureq::AgentBuilder::new()
        .redirects(0)
        .timeout(std::time::Duration::from_secs(15))
        .build();

    let mut resp = None;
    for hop in 0..=MAX_IMAGE_REDIRECTS {
        match agent
            .get(&current_url)
            .set("User-Agent", "PlanFlow/0.6")
            .call()
        {
            Ok(ok_resp) => {
                let status = ok_resp.status();
                if matches!(status, 301 | 302 | 303 | 307 | 308) {
                    if hop == MAX_IMAGE_REDIRECTS {
                        return Err(DomainError::validation(
                            "CONVERTER_URL_REDIRECT_LIMIT",
                            "Qua nhieu buoc chuyen huong khi tai anh.",
                        ));
                    }
                    let loc = ok_resp.header("Location").ok_or_else(|| {
                        DomainError::validation(
                            "CONVERTER_URL_INVALID",
                            "Chuyen huong anh thieu Location.",
                        )
                    })?;
                    let next_raw = resolve_redirect_url(&current_url, loc)?;
                    let validated = validate_image_url_syntax(&next_raw)?;
                    resolve_and_verify_public_host(&validated.1, validated.2)?;
                    current_url = validated.0;
                    host = validated.1;
                    port = validated.2;
                    continue;
                }
                resp = Some(ok_resp);
                break;
            }
            Err(err) => {
                return Err(DomainError::unexpected(
                    "CONVERTER_URL_FETCH_FAILED",
                    format!("Khong tai duoc anh tu web: {err}"),
                ));
            }
        }
    }
    let _ = (host, port);
    let resp = resp.ok_or_else(|| {
        DomainError::unexpected(
            "CONVERTER_URL_FETCH_FAILED",
            "Khong nhan duoc phan hoi anh.",
        )
    })?;
    let trimmed = current_url.as_str();

    let content_type = resp.header("Content-Type").unwrap_or("").to_string();
    let mut bytes = Vec::new();
    let limit = u64::try_from(MAX_URL_IMAGE_BYTES + 1).unwrap_or(15 * 1024 * 1024 + 1);
    resp.into_reader()
        .take(limit)
        .read_to_end(&mut bytes)
        .map_err(|err| {
            DomainError::unexpected(
                "CONVERTER_URL_READ_FAILED",
                format!("Loi doc du lieu anh tu web: {err}"),
            )
        })?;

    if bytes.is_empty() || bytes.len() > MAX_URL_IMAGE_BYTES {
        return Err(DomainError::validation(
            "CONVERTER_URL_SIZE",
            "Kich thuoc anh tu web rong hoac vuot qua gioi han 15 MB.",
        ));
    }

    let Some(ext) = detect_image_ext_from_response(&content_type, trimmed, &bytes) else {
        return Err(DomainError::validation(
            "CONVERTER_URL_NOT_IMAGE",
            "Duong dan khong tra ve tep anh hop le.",
        ));
    };

    let url_no_query = trimmed.split(['?', '#']).next().unwrap_or(trimmed);
    let raw_seg = url_no_query.rsplit('/').next().unwrap_or("");
    let seg_stem = Path::new(raw_seg)
        .file_stem()
        .and_then(|s| s.to_str())
        .map(sanitize_stem)
        .filter(|s| !s.is_empty() && s != "tai-lieu");
    let stem = seg_stem.unwrap_or_else(|| {
        let secs = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs() % 86_400)
            .unwrap_or(0);
        format!("anh-web-{secs:05}")
    });

    let mime_sub = if ext == "jpg" { "jpeg" } else { ext };
    let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
    Ok(FetchedImageDto {
        file_name: format!("{stem}.{ext}"),
        ext: ext.to_string(),
        size_bytes: u64::try_from(bytes.len()).unwrap_or(0),
        base64_data: format!("data:image/{mime_sub};base64,{b64}"),
    })
}

// Dinh dang tham so chuan Windows explorer.exe: chi boc ngoac kep quanh duong dan, khong boc ca /select,
fn format_windows_explorer_raw_arg(path: &Path, is_file: bool) -> String {
    let raw = path.to_string_lossy().replace('/', "\\");
    let stripped = raw.strip_prefix(r"\\?\").unwrap_or(&raw);
    let clean = stripped.replace('"', "");
    if is_file {
        format!("/select,\"{clean}\"")
    } else {
        format!("\"{clean}\"")
    }
}

pub fn open_path_in_explorer(raw_path: &str) -> DomainResult<()> {
    let p = Path::new(raw_path.trim());
    if !p.exists() {
        return Err(DomainError::not_found(
            "EXPLORER_PATH_MISSING",
            "Khong tim thay tep hoac thu muc tren may.",
        ));
    }
    #[cfg(target_os = "windows")]
    let spawn_res = {
        use std::os::windows::process::CommandExt;
        let resolved = fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf());
        let raw_arg = format_windows_explorer_raw_arg(&resolved, p.is_file());
        Command::new("explorer.exe").raw_arg(raw_arg).spawn()
    };

    #[cfg(target_os = "macos")]
    let spawn_res = Command::new("open").arg(p).spawn();

    #[cfg(all(unix, not(target_os = "macos")))]
    let spawn_res = Command::new("xdg-open").arg(p).spawn();

    spawn_res.map(|_| ()).map_err(|err| {
        DomainError::unexpected(
            "EXPLORER_OPEN_FAILED",
            format!("Khong mo duoc thu muc: {err}"),
        )
    })
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use super::*;

    #[test]
    fn docx_export_and_extract_roundtrip_preserves_vietnamese_utf8() {
        let bytes = build_docx_bytes(
            "Biên bản họp Đồ án",
            "I. Nội dung\n- Chốt Chương 1 & 2 trước 17:00\nNam gửi slide demo.",
        )
        .unwrap();
        let text = extract_docx_text_from_bytes(&bytes).unwrap();
        assert!(text.contains("Biên bản họp Đồ án"));
        assert!(text.contains("Chốt Chương 1 & 2 trước 17:00"));
        assert!(text.contains("Nam gửi slide demo."));
    }

    #[test]
    fn csv_and_xlsx_roundtrip_preserves_quotes_and_vietnamese() {
        let rows = vec![
            vec!["Việc".to_string(), "Ghi chú".to_string()],
            vec!["Nộp đồ án".to_string(), "Bản \"cuối\", có PDF".to_string()],
        ];
        let tmp_xlsx = std::env::temp_dir().join(format!(
            "planflow_test_{}_{}.xlsx",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        write_xlsx_from_rows(&tmp_xlsx, &rows).unwrap();
        let bytes = fs::read(&tmp_xlsx).unwrap();
        let extracted = extract_spreadsheet_text_from_bytes(&bytes).unwrap();
        assert!(extracted.contains("Nộp đồ án"));
        assert!(extracted.contains("Bản \"cuối\", có PDF"));
        let _ = fs::remove_file(&tmp_xlsx);

        let parsed = parse_csv_rows("\u{FEFF}A,B\r\n\"Nộp, xong\",\"Có \"\"PDF\"\"\"\r\n");
        assert_eq!(parsed.len(), 2);
        assert_eq!(parsed[1][0], "Nộp, xong");
        assert_eq!(parsed[1][1], "Có \"PDF\"");
    }

    #[test]
    fn sanitize_and_reject_unsupported_pair() {
        assert_eq!(
            sanitize_stem("Bao cao: 31/12/2026*"),
            "Bao cao_ 31_12_2026_"
        );
        let err = extract_document_text("virus.exe", "YWJj");
        assert!(err.is_err());
    }

    #[test]
    fn image_roundtrip_converts_png_to_jpg70_webp_ico_and_pdf() {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let src_png = std::env::temp_dir().join(format!("planflow_img_test_{nanos}.png"));
        let mut rgba = image::RgbaImage::new(32, 32);
        for (x, y, px) in rgba.enumerate_pixels_mut() {
            let alpha = if x < 16 { 128 } else { 255 };
            *px = image::Rgba([(x * 8) as u8, (y * 8) as u8, 200, alpha]);
        }
        DynamicImage::ImageRgba8(rgba)
            .save_with_format(&src_png, ImageFormat::Png)
            .unwrap();

        let mut created = vec![src_png.clone()];
        for target in ["jpg70", "webp", "ico", "pdf"] {
            let res = convert_file(ConvertFileRequest {
                source_path: Some(src_png.to_string_lossy().to_string()),
                file_name: None,
                base64_data: None,
                target_format: target.to_string(),
            })
            .unwrap();
            let out_p = PathBuf::from(&res.output_path);
            assert!(out_p.is_file(), "Missing output for {target}");
            if target == "jpg70" {
                assert!(res.output_name.ends_with("-70.jpg"));
            }
            if target == "pdf" {
                let bytes = fs::read(&out_p).unwrap();
                assert!(bytes.starts_with(b"%PDF-1.4"));
            }
            created.push(out_p);
        }

        for p in created {
            let _ = fs::remove_file(p);
        }
    }

    #[test]
    fn docx_to_html_and_epub_and_csv_to_json_work_cleanly() {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let src_docx = std::env::temp_dir().join(format!("planflow_doc_test_{nanos}.docx"));
        let docx_bytes = build_docx_bytes(
            "Báo cáo Đồ án",
            "I. Tổng quan\nHoàn thành Chương 1 và Chương 2.",
        )
        .unwrap();
        fs::write(&src_docx, docx_bytes).unwrap();

        let html_res = convert_file(ConvertFileRequest {
            source_path: Some(src_docx.to_string_lossy().to_string()),
            file_name: None,
            base64_data: None,
            target_format: "html".to_string(),
        })
        .unwrap();
        let html_text = fs::read_to_string(&html_res.output_path).unwrap();
        assert!(html_text.contains("<!DOCTYPE html>"));
        assert!(html_text.contains("Hoàn thành Chương 1 và Chương 2."));

        let epub_res = convert_file(ConvertFileRequest {
            source_path: Some(src_docx.to_string_lossy().to_string()),
            file_name: None,
            base64_data: None,
            target_format: "epub".to_string(),
        })
        .unwrap();
        let epub_bytes = fs::read(&epub_res.output_path).unwrap();
        let mut archive = ZipArchive::new(Cursor::new(epub_bytes)).unwrap();
        {
            let mut first = archive.by_index(0).unwrap();
            assert_eq!(first.name().unwrap(), "mimetype");
            let mut mt = String::new();
            first.read_to_string(&mut mt).unwrap();
            assert_eq!(mt, "application/epub+zip");
        }
        let mut chapter = String::new();
        archive
            .by_name("OEBPS/chapter1.xhtml")
            .unwrap()
            .read_to_string(&mut chapter)
            .unwrap();
        assert!(chapter.contains("Hoàn thành Chương 1 và Chương 2."));

        let src_csv = std::env::temp_dir().join(format!("planflow_csv_test_{nanos}.csv"));
        fs::write(&src_csv, "Tên việc,Trạng thái\nNộp đồ án,Xong\n").unwrap();
        let json_res = convert_file(ConvertFileRequest {
            source_path: Some(src_csv.to_string_lossy().to_string()),
            file_name: None,
            base64_data: None,
            target_format: "json".to_string(),
        })
        .unwrap();
        let json_raw = fs::read_to_string(&json_res.output_path).unwrap();
        let parsed: Value = serde_json::from_str(&json_raw).unwrap();
        assert_eq!(parsed[0]["Tên việc"], "Nộp đồ án");
        assert_eq!(parsed[0]["Trạng thái"], "Xong");

        for p in [
            src_docx,
            PathBuf::from(html_res.output_path),
            PathBuf::from(epub_res.output_path),
            src_csv,
            PathBuf::from(json_res.output_path),
        ] {
            let _ = fs::remove_file(p);
        }
    }

    #[test]
    fn windows_explorer_arg_quotes_only_path_for_select() {
        let file_p = Path::new(r"\\?\C:/Users/HP/Documents/Báo cáo đồ án/tệp mẫu.pdf");
        assert_eq!(
            format_windows_explorer_raw_arg(file_p, true),
            "/select,\"C:\\Users\\HP\\Documents\\Báo cáo đồ án\\tệp mẫu.pdf\""
        );
        let dir_p = Path::new(r"\\?\C:\Users\HP\Documents\PlanFlow-Converted");
        assert_eq!(
            format_windows_explorer_raw_arg(dir_p, false),
            "\"C:\\Users\\HP\\Documents\\PlanFlow-Converted\""
        );
    }

    #[test]
    fn detect_image_ext_handles_content_type_magic_bytes_and_cdn_urls() {
        assert_eq!(
            detect_image_ext_from_response(
                "image/webp; charset=utf-8",
                "https://cdn.test/img",
                &[]
            ),
            Some("webp")
        );
        assert_eq!(
            detect_image_ext_from_response("image/jpeg", "https://cdn.test/photo?id=123", &[]),
            Some("jpg")
        );
        let png_magic = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
        assert_eq!(
            detect_image_ext_from_response(
                "application/octet-stream",
                "https://lh3.googleusercontent.com/abc123",
                &png_magic
            ),
            Some("png")
        );
        let jpg_magic = [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10];
        assert_eq!(
            detect_image_ext_from_response("", "https://fbcdn.net/x", &jpg_magic),
            Some("jpg")
        );
        let webp_magic = b"RIFF\x20\x00\x00\x00WEBP";
        assert_eq!(
            detect_image_ext_from_response("", "https://cdn.test/noext", webp_magic),
            Some("webp")
        );
        assert_eq!(
            detect_image_ext_from_response(
                "text/html; charset=utf-8",
                "https://example.com/fake.png",
                b"<html>not image</html>"
            ),
            None
        );
    }

    #[test]
    fn image_url_ssrf_guard_blocks_internal_hosts_and_ips() {
        assert!(validate_image_url_syntax("https://example.com/photo.png").is_ok());
        assert!(validate_image_url_syntax("http://127.0.0.1/secret.png").is_err());
        assert!(validate_image_url_syntax("http://localhost:8080/a.png").is_err());
        assert!(validate_image_url_syntax("http://169.254.169.254/latest/meta-data").is_err());
        assert!(validate_image_url_syntax("http://192.168.1.5/a.png").is_err());
        assert!(validate_image_url_syntax("http://[::1]/a.png").is_err());
        assert!(validate_image_url_syntax("http://user@example.com/a.png").is_err());
        assert!(validate_image_url_syntax("file:///C:/Windows/win.ini").is_err());
        assert!(!is_public_ip("100.64.0.1".parse().unwrap()));
        assert!(!is_public_ip("::ffff:127.0.0.1".parse().unwrap()));
        assert!(is_public_ip("93.184.216.34".parse().unwrap()));
    }
}
