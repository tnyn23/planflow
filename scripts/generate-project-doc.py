# Script sinh tai lieu Microsoft Word (.docx) tong quan du an PlanFlow
# Chay: python scripts/generate-project-doc.py
# Dau ra: docs/exports/PlanFlow_Tai_Lieu_Tong_Quan_Du_An.docx (duoc .gitignore bo qua)

from pathlib import Path
from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Cm, Pt, RGBColor

# Bang mau chuan M1 Claude Terracotta cua PlanFlow
HEX_ACCENT = "C96442"
HEX_INK = "2D2A24"
HEX_MUTED = "6E675B"
HEX_PAPER = "F7F3EA"
HEX_ALT_ROW = "FAF7F2"
HEX_BORDER = "DCD4C6"
HEX_WHITE = "FFFFFF"

COLOR_ACCENT = RGBColor(0xC9, 0x64, 0x42)
COLOR_INK = RGBColor(0x2D, 0x2A, 0x24)
COLOR_MUTED = RGBColor(0x6E, 0x67, 0x5B)
COLOR_WHITE = RGBColor(0xFF, 0xFF, 0xFF)


def set_cell_shading(cell, fill_hex: str) -> None:
    shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    cell._tc.get_or_add_tcPr().append(shading)


def set_cell_margins(cell, top=90, bottom=90, left=130, right=130) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_mar = OxmlElement("w:tcMar")
    for side, val in (("top", top), ("bottom", bottom), ("left", left), ("right", right)):
        node = OxmlElement(f"w:{side}")
        node.set(qn("w:w"), str(val))
        node.set(qn("w:type"), "dxa")
        tc_mar.append(node)
    tc_pr.append(tc_mar)


def set_table_borders(table, border_hex: str = HEX_BORDER) -> None:
    tbl_pr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'  <w:top w:val="single" w:sz="6" w:space="0" w:color="{border_hex}"/>'
        f'  <w:left w:val="none"/>'
        f'  <w:bottom w:val="single" w:sz="8" w:space="0" w:color="{HEX_ACCENT}"/>'
        f'  <w:right w:val="none"/>'
        f'  <w:insideH w:val="single" w:sz="4" w:space="0" w:color="{border_hex}"/>'
        f'  <w:insideV w:val="single" w:sz="4" w:space="0" w:color="{border_hex}"/>'
        f"</w:tblBorders>"
    )
    tbl_pr.append(borders)


def prevent_row_split(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    tr_pr.append(OxmlElement("w:cantSplit"))


def repeat_header_row(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    tr_pr.append(OxmlElement("w:tblHeader"))


def add_page_number_field(run, field_name: str) -> None:
    fld_begin = OxmlElement("w:fldChar")
    fld_begin.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = f" {field_name} "
    fld_sep = OxmlElement("w:fldChar")
    fld_sep.set(qn("w:fldCharType"), "separate")
    fld_end = OxmlElement("w:fldChar")
    fld_end.set(qn("w:fldCharType"), "end")
    run._r.append(fld_begin)
    run._r.append(instr)
    run._r.append(fld_sep)
    run._r.append(fld_end)


def configure_document(doc: Document) -> None:
    section = doc.sections[0]
    section.page_width = Cm(21.0)
    section.page_height = Cm(29.7)
    section.top_margin = Cm(2.1)
    section.bottom_margin = Cm(2.0)
    section.left_margin = Cm(2.1)
    section.right_margin = Cm(2.1)
    section.different_first_page_header_footer = True

    normal = doc.styles["Normal"]
    normal.font.name = "Segoe UI"
    normal.font.size = Pt(10.5)
    normal.font.color.rgb = COLOR_INK
    normal.paragraph_format.space_after = Pt(5)
    normal.paragraph_format.line_spacing = 1.18

    # Header & Footer cho cac trang noi dung (tu trang 2 tro di)
    header_p = section.header.paragraphs[0]
    header_p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    hr = header_p.add_run("PlanFlow  |  Tài liệu Tổng quan, Đặc tả & Kiến trúc Dự án")
    hr.font.name = "Segoe UI"
    hr.font.size = Pt(8.5)
    hr.font.color.rgb = COLOR_MUTED

    footer_p = section.footer.paragraphs[0]
    footer_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    fr1 = footer_p.add_run("PlanFlow (Rust + Tauri v2 + React 19)  •  Trang ")
    fr1.font.name = "Segoe UI"
    fr1.font.size = Pt(8.5)
    fr1.font.color.rgb = COLOR_MUTED
    fr_pg = footer_p.add_run()
    fr_pg.font.name = "Segoe UI"
    fr_pg.font.size = Pt(8.5)
    fr_pg.font.color.rgb = COLOR_ACCENT
    fr_pg.bold = True
    add_page_number_field(fr_pg, "PAGE")
    fr2 = footer_p.add_run(" / ")
    fr2.font.name = "Segoe UI"
    fr2.font.size = Pt(8.5)
    fr2.font.color.rgb = COLOR_MUTED
    fr_num = footer_p.add_run()
    fr_num.font.name = "Segoe UI"
    fr_num.font.size = Pt(8.5)
    fr_num.font.color.rgb = COLOR_MUTED
    add_page_number_field(fr_num, "NUMPAGES")


def add_chapter_heading(doc: Document, number: str, title: str) -> None:
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(14)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.keep_with_next = True
    p_pr = p._p.get_or_add_pPr()
    p_bdr = parse_xml(
        f'<w:pBdr {nsdecls("w")}>'
        f'  <w:bottom w:val="single" w:sz="12" w:space="4" w:color="{HEX_ACCENT}"/>'
        f"</w:pBdr>"
    )
    p_pr.append(p_bdr)

    r_num = p.add_run(f"CHƯƠNG {number}  ")
    r_num.font.name = "Segoe UI"
    r_num.font.size = Pt(11)
    r_num.bold = True
    r_num.font.color.rgb = COLOR_ACCENT

    r_title = p.add_run(title)
    r_title.font.name = "Segoe UI"
    r_title.font.size = Pt(15)
    r_title.bold = True
    r_title.font.color.rgb = COLOR_INK


def add_sub_heading(doc: Document, title: str) -> None:
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.keep_with_next = True
    r = p.add_run(title)
    r.font.name = "Segoe UI"
    r.font.size = Pt(12)
    r.bold = True
    r.font.color.rgb = COLOR_ACCENT


def add_paragraph(doc: Document, text: str, bold_prefix: str = "") -> None:
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(5)
    if bold_prefix:
        rb = p.add_run(bold_prefix)
        rb.bold = True
        rb.font.name = "Segoe UI"
        rb.font.size = Pt(10.5)
        rb.font.color.rgb = COLOR_INK
    r = p.add_run(text)
    r.font.name = "Segoe UI"
    r.font.size = Pt(10.5)
    r.font.color.rgb = COLOR_INK


def add_bullet(doc: Document, bold_prefix: str, text: str) -> None:
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.line_spacing = 1.15
    if bold_prefix:
        rb = p.add_run(bold_prefix)
        rb.bold = True
        rb.font.name = "Segoe UI"
        rb.font.size = Pt(10)
        rb.font.color.rgb = COLOR_INK
    r = p.add_run(text)
    r.font.name = "Segoe UI"
    r.font.size = Pt(10)
    r.font.color.rgb = COLOR_INK


def add_callout(doc: Document, title: str, body: str) -> None:
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    cell = table.cell(0, 0)
    cell.width = Cm(16.8)
    set_cell_shading(cell, HEX_PAPER)
    set_cell_margins(cell, top=120, bottom=120, left=180, right=160)
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_bdr = parse_xml(
        f'<w:tcBorders {nsdecls("w")}>'
        f'  <w:top w:val="single" w:sz="4" w:space="0" w:color="{HEX_BORDER}"/>'
        f'  <w:left w:val="single" w:sz="24" w:space="0" w:color="{HEX_ACCENT}"/>'
        f'  <w:bottom w:val="single" w:sz="4" w:space="0" w:color="{HEX_BORDER}"/>'
        f'  <w:right w:val="single" w:sz="4" w:space="0" w:color="{HEX_BORDER}"/>'
        f"</w:tcBorders>"
    )
    tc_pr.append(tc_bdr)
    prevent_row_split(table.rows[0])

    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(3)
    rt = p.add_run(title)
    rt.bold = True
    rt.font.name = "Segoe UI"
    rt.font.size = Pt(10.5)
    rt.font.color.rgb = COLOR_ACCENT

    p2 = cell.add_paragraph()
    p2.paragraph_format.space_after = Pt(0)
    p2.paragraph_format.line_spacing = 1.15
    rb = p2.add_run(body)
    rb.font.name = "Segoe UI"
    rb.font.size = Pt(9.8)
    rb.font.color.rgb = COLOR_INK

    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(4)


def add_styled_table(
    doc: Document,
    headers: list[str],
    rows: list[list[str]],
    col_widths_cm: list[float],
) -> None:
    table = doc.add_table(rows=1 + len(rows), cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    set_table_borders(table)

    # Hang tieu de lap lai khi sang trang moi
    hdr_row = table.rows[0]
    repeat_header_row(hdr_row)
    prevent_row_split(hdr_row)
    for i, text in enumerate(headers):
        cell = hdr_row.cells[i]
        cell.width = Cm(col_widths_cm[i])
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        set_cell_shading(cell, HEX_ACCENT)
        set_cell_margins(cell, top=100, bottom=100, left=110, right=110)
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(text)
        r.bold = True
        r.font.name = "Segoe UI"
        r.font.size = Pt(9.5)
        r.font.color.rgb = COLOR_WHITE

    for r_idx, row_data in enumerate(rows):
        row = table.rows[r_idx + 1]
        prevent_row_split(row)
        bg = HEX_ALT_ROW if r_idx % 2 == 1 else HEX_WHITE
        for c_idx, val in enumerate(row_data):
            cell = row.cells[c_idx]
            cell.width = Cm(col_widths_cm[c_idx])
            cell.vertical_alignment = WD_ALIGN_VERTICAL.TOP
            set_cell_shading(cell, bg)
            set_cell_margins(cell, top=80, bottom=80, left=110, right=110)
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.12
            r = p.add_run(val)
            r.font.name = "Segoe UI"
            r.font.size = Pt(9.2)
            r.font.color.rgb = COLOR_INK
            if c_idx == 0:
                r.bold = True

    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(4)


def add_code_block(doc: Document, lines: list[str]) -> None:
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    cell = table.cell(0, 0)
    cell.width = Cm(16.8)
    set_cell_shading(cell, "F2EFE9")
    set_cell_margins(cell, top=100, bottom=100, left=150, right=150)
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_bdr = parse_xml(
        f'<w:tcBorders {nsdecls("w")}>'
        f'  <w:top w:val="single" w:sz="4" w:space="0" w:color="{HEX_BORDER}"/>'
        f'  <w:left w:val="single" w:sz="4" w:space="0" w:color="{HEX_BORDER}"/>'
        f'  <w:bottom w:val="single" w:sz="4" w:space="0" w:color="{HEX_BORDER}"/>'
        f'  <w:right w:val="single" w:sz="4" w:space="0" w:color="{HEX_BORDER}"/>'
        f"</w:tcBorders>"
    )
    tc_pr.append(tc_bdr)
    prevent_row_split(table.rows[0])

    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.line_spacing = 1.12
    r = p.add_run("\n".join(lines))
    r.font.name = "Consolas"
    r.font.size = Pt(8.8)
    r.font.color.rgb = COLOR_INK

    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(4)


def add_cover_page(doc: Document) -> None:
    # Dai mau Terracotta tren cung trang bia
    bar = doc.add_table(rows=1, cols=1)
    bar.alignment = WD_TABLE_ALIGNMENT.CENTER
    bar.autofit = False
    c = bar.cell(0, 0)
    c.width = Cm(16.8)
    set_cell_shading(c, HEX_ACCENT)
    set_cell_margins(c, top=140, bottom=140, left=180, right=180)
    bp = c.paragraphs[0]
    bp.paragraph_format.space_after = Pt(0)
    br = bp.add_run("TÀI LIỆU TỔNG QUAN & THIẾT KẾ PHẦN MỀM  •  PHIÊN BẢN 1.0")
    br.bold = True
    br.font.name = "Segoe UI"
    br.font.size = Pt(9.5)
    br.font.color.rgb = COLOR_WHITE

    sp = doc.add_paragraph()
    sp.paragraph_format.space_before = Pt(48)

    p_title = doc.add_paragraph()
    p_title.paragraph_format.space_after = Pt(8)
    rt = p_title.add_run("PLANFLOW")
    rt.font.name = "Segoe UI"
    rt.font.size = Pt(38)
    rt.bold = True
    rt.font.color.rgb = COLOR_ACCENT

    p_sub = doc.add_paragraph()
    p_sub.paragraph_format.space_after = Pt(18)
    rs = p_sub.add_run(
        "Ứng dụng Desktop Windows Ghi chú Block, Lên Kế hoạch Ngày/Tuần,\n"
        "Theo dõi Mốc Dài hạn & Trợ lý AI Review (Strict Mentor)"
    )
    rs.font.name = "Segoe UI"
    rs.font.size = Pt(15)
    rs.font.color.rgb = COLOR_INK

    p_desc = doc.add_paragraph()
    p_desc.paragraph_format.space_after = Pt(36)
    rd = p_desc.add_run(
        "Tài liệu này tổng hợp trọn vẹn tầm nhìn sản phẩm, luồng sử dụng hằng ngày, "
        "bộ chuẩn giao diện UI/UX (16 vòng thiết kế), đặc tả yêu cầu (FR/NFR/BR/UC), "
        "kiến trúc Rust Clean Modular Monolith + Tauri v2, thiết kế SQLite Sync-Ready, "
        "quy trình CI/CD và lộ trình 4 phiên bản v0.1 → v0.4."
    )
    rd.font.name = "Segoe UI"
    rd.font.size = Pt(10.8)
    rd.font.color.rgb = COLOR_MUTED

    add_styled_table(
        doc,
        ["Hạng mục", "Thông tin chốt"],
        [
            ["Tên sản phẩm", "PlanFlow (PlanFlow.exe / Bộ cài Windows .msi)"],
            ["Công nghệ lõi", "Rust (Cargo Workspace) + Tauri v2 + React 19 + TypeScript + Tailwind CSS"],
            ["Kiến trúc phần mềm", "Clean Architecture + Modular Monolith (6 Vertical Modules + Architecture Tests)"],
            ["Lưu trữ & Bảo mật", "SQLite nhúng (rusqlite WAL, Sync-Ready UUID v4) + Mã hóa API Key bằng Windows DPAPI"],
            ["Triết lý AI cốt lõi", "AI Strict Mentor gợi ý (Suggest-Only) + Khóa sửa tay tự động BR-002 + Fallback Heuristic Offline"],
            ["Giao diện chuẩn", "M1 Claude Terracotta (Ngày) ↔ NG1 Night Warm (Đêm 19:00) • Solar Bold Duotone (0% Emoji UI)"],
            ["Trạng thái hiện tại", "Hoàn tất 100% Tài liệu, Template Rust tái sử dụng & 7 CI/CD Workflows — Sẵn sàng lập trình v0.1"],
            ["Ngày ban hành", "30/12/2026"],
        ],
        [4.8, 12.0],
    )

    doc.add_page_break()


def build_document(output_path: Path) -> None:
    doc = Document()
    configure_document(doc)
    add_cover_page(doc)

    # -------------------------------------------------------------------------
    # CHUONG 1: TONG QUAN SAN PHAM & PHAM VI
    # -------------------------------------------------------------------------
    add_chapter_heading(doc, "1", "Tổng quan Sản phẩm, Bài toán & Phạm vi")
    add_paragraph(
        doc,
        "PlanFlow ra đời để giải quyết tình trạng rời rạc công cụ của người làm việc chuyên sâu trên Windows: "
        "ghi chú nằm một nơi, kế hoạch ngày/tuần nằm một nơi, các mốc công việc dài hạn không gắn kết với "
        "lịch làm việc hôm nay, còn công cụ AI lại phụ thuộc Internet và dễ tự ý sắp xếp làm hỏng quyết định "
        "mà người dùng đã cân nhắc bằng tay.",
    )
    add_sub_heading(doc, "1.1. 5 Trụ cột Giá trị Cốt lõi")
    add_bullet(doc, "1. Kế hoạch Ngày (Timebox) & Tuần (Eisenhower 2×2): ", "Kết hợp danh sách thẻ công việc giàu thông tin với trục giờ 08:00–20:00, bộ đếm Pomodoro và mục Đang chờ phản hồi (@NgườiLiênQuan).")
    add_bullet(doc, "2. Ghi chú Block & Đồng bộ Markdown 2 chiều: ", "Soạn thảo dạng Block kèm Slash Menu (/), liên kết 2 chiều [[Backlinks]], kho Reading List, đính kèm ảnh/tệp và đồng bộ trực tiếp ra thư mục .md trên máy.")
    add_bullet(doc, "3. Mốc Dài hạn & Lịch Âm Việt Nam (UTC+7): ", "Quản lý 4 loại Mốc (Deadline, Sự kiện lặp hằng năm, OKR có mốc con, Mốc học tập), xem Lịch tháng có Âm lịch, Timeline 2 tuần và xuất/nhập tệp lịch .ics.")
    add_bullet(doc, "4. Trợ lý AI Strict Mentor — Con người Làm chủ: ", "Chấm điểm cân bằng tải 0–100, phát hiện quá tải/trễ mốc, chia lộ trình ngược từ Mốc và tách việc nhỏ. Tuyệt đối không ghi đè trường người dùng đã sửa tay (BR-002) và chạy được ngay cả khi mất mạng qua Heuristic Engine thuần Rust.")
    add_bullet(doc, "5. Local-First, Nhẹ & An toàn Dữ liệu Tuyệt đối: ", "Chạy bản địa trên Windows không cần server, lưu SQLite WAL có sẵn cột đồng bộ tương lai, mã hóa API key bằng Windows DPAPI, tự sao lưu 14 ngày và giữ Thùng rác 30 ngày.")

    add_sub_heading(doc, "1.2. Phạm vi Thực hiện & Danh sách Loại bỏ Rõ ràng (Non-Goals)")
    add_styled_table(
        doc,
        ["Nhóm", "Nội dung", "Lý do chốt"],
        [
            ["TRONG PHẠM VI (v0.1–v0.4)", "6 màn hình chính + 2 cửa sổ nổi (Spotlight Ctrl+Shift+Space & Pomodoro 56px), SQLite offline, AI đa nhà cung cấp + Heuristic, Markdown 2 chiều, PDF A4, .ics, .planflow.zip, Song ngữ VI/EN.", "Bao phủ trọn vẹn chu trình ghi chú → lập kế hoạch → thực thi → đánh giá → lưu trữ."],
            ["NGOÀI PHẠM VI (Đã loại bỏ)", "Khóa PIN (Y3), Rescue Day (PN0), Decision Log (DC0), Đọc tiêu đề cửa sổ Windows (BL0), Freeze Mode (VC0), Bản đồ/giáo trình học Rust (LR2).", "Giữ sản phẩm tập trung 100% vào năng suất thực chiến, tránh phình giao diện và bảo vệ quyền riêng tư."],
            ["DỰ PHÒNG TƯƠNG LAI (v0.5+)", "Đồng bộ đám mây đa thiết bị (Cloud Sync), ứng dụng Mobile, cộng tác nhiều người.", "Đã chuẩn bị sẵn UUID v4, updated_at_utc, deleted_at_utc trong SQLite để nâng cấp không cần đập bỏ DB."],
        ],
        [3.8, 7.6, 5.4],
    )

    # -------------------------------------------------------------------------
    # CHUONG 2: LUONG HOAT DONG HANG NGAY (USER WORKFLOWS)
    # -------------------------------------------------------------------------
    add_chapter_heading(doc, "2", "Luồng Hoạt động Hằng ngày của Người dùng")
    add_paragraph(
        doc,
        "Để hình dung cách PlanFlow hỗ trợ công việc thực tế mỗi ngày, dưới đây là chu trình vận hành khép kín từ sáng đến tối:",
    )
    add_styled_table(
        doc,
        ["Thời điểm", "Hoạt động trong PlanFlow", "Tính năng / Mã thiết kế tham gia"],
        [
            ["08:00 Sáng\nKhởi động ngày", "App chạy sẵn gọn ở Silent System Tray (SP3), tự sinh Daily Note chứa việc dở hôm qua và cảnh báo Mốc sắp tới. Người dùng mở Dashboard (D2) chọn tối đa 3 việc quan trọng nhất (MITs) và ghi nhận năng lượng sáng.", "RT3, D2, MITs, W5, A3 Card Stack, J1 Mood Picker"],
            ["08:30 – 17:30\nThực thi tập trung", "Kéo công việc vào Trục giờ Timebox (08:00–20:00). Bật Pomodoro gắn trên thẻ (W2) hoặc thu nhỏ app để Widget tròn 56px (ZM3) nổi góc màn hình VS Code/trình duyệt. Khi nảy ra ý tưởng hay việc gấp từ bất kỳ ứng dụng nào, nhấn Ctrl+Shift+Space bật Spotlight (Q1) gõ nhanh '!P1 @Mốc ~45m #tag' hoặc nói tiếng Việt (VO3).", "N1 Timebox, W1, W2, ZM3, Q1 Spotlight, VO3 Voice, SD2 Crisp Pop"],
            ["Bất kỳ lúc nào\nSửa tay & Kiểm soát", "Người dùng bấm trực tiếp trên thẻ để đổi độ ưu tiên (P1–P4), góc Eisenhower hay bấm −/+ 15m chỉnh thời lượng. Hệ thống tự bật khóa 🔒 Manual (BR-002) cho đúng trường vừa sửa.", "BR-002 Manual Override Lock, M2 HoverCard"],
            ["Giữa / Cuối ngày\nAI Review & Tối ưu", "Bấm 'AI Đánh giá' hoặc chat ở khung phải (SC1). AI giọng Strict Mentor (TN3) chấm điểm 0–100, cảnh báo nếu tổng tải > 480m (WR1) hoặc Mốc có nguy cơ trễ, đề xuất cắt P4. Người dùng duyệt và bấm 'Áp dụng 1-click' từng gợi ý ưng ý.", "C1/SC1, TN3, WR1, CS1 Token Guard, Heuristic Offline"],
            ["19:00 Tối\nTự dịu mắt & Tổng kết", "Giao diện tự chuyển từ M1 Claude Terracotta sang NG1 Claude Night Warm (Y4). Tick thói quen trên Heatmap 5 tuần (H3), lưu thành tựu đáng nhớ vào Tường Chiến Thắng (WJ1), và cuối tuần xuất báo cáo PDF 1 trang A4 Executive (PD2).", "Y4, NG1, H3, G3 XP, WJ1 Win Jar, PD2 PDF A4, BK3 Snapshot"],
        ],
        [2.8, 9.2, 4.8],
    )

    # -------------------------------------------------------------------------
    # CHUONG 3: THIET KE GIAO DIEN UI/UX (16 VONG)
    # -------------------------------------------------------------------------
    add_chapter_heading(doc, "3", "Hệ thống Thiết kế Giao diện UI/UX (Đã chốt 16 Vòng)")
    add_paragraph(
        doc,
        "Toàn bộ thẩm mỹ, phông chữ, biểu tượng, bố cục và chuyển động đã được chọn lọc và khóa cứng trong tài liệu docs/UI_UX_DESIGN_SPEC.md để đảm bảo khi lập trình không phải đoán thiết kế:",
    )
    add_styled_table(
        doc,
        ["Thành phần UI/UX", "Quyết định đã khóa", "Thông số kỹ thuật chính"],
        [
            ["Chế độ Ngày (M1)", "Claude Terracotta — ấm áp như sổ tay giấy", "Nền #F7F3EA • Sidebar #EBE6DC • Thẻ #FFFFFF • Chữ #2D2A24 • Nhấn #C96442"],
            ["Chế độ Đêm (NG1)", "Claude Night Warm — tự chuyển lúc 19:00 (Y4)", "Nền #1B1917 • Sidebar #141311 • Thẻ #262320 • Chữ #EDE8E0 • Nhấn #E07A5F"],
            ["Phông chữ & Nền (F6, B4)", "IBM Plex Sans + IBM Plex Mono trên sổ kẻ dòng", "Nhúng sẵn offline (@fontsource), bật tabular-nums; đường kẻ sổ cách đều 28px"],
            ["Hệ Icon (IP1, IF1, EM1)", "Solar Bold Duotone (@solar-icons/react)", "Icon trần gọn không bọc khung, đa sắc Pastel ấm (CO2); 0% Emoji trên toàn bộ UI"],
            ["Chuyển động (F2)", "animate-ui × uiarc mượt mà & tôn trọng Reduced Motion", "260ms cubic-bezier(0.22, 1, 0.36, 1); hỗ trợ đầy đủ prefers-reduced-motion: reduce"],
            ["3 Component Uiverse.io (MIT)", "IosSwitch (SW2) • MessageBoxInput (MB2) • MoodReactionPicker (MO1)", "Giữ nguyên hiệu ứng gốc + comment bản quyền MIT (zanina-yassine, vinodjangid07, lvloper)"],
            ["7 Component Lucian UX/UI (MIT)", "#432 Upload • #431 Date Picker • #479 HSV Color • #076/#437 Toolbars • #415 Breadcrumb • #449 Pagination", "Ánh xạ trực tiếp biến --ux-* sang token M1/NG1, giữ nguyên vật lý lò xo & hỗ trợ bàn phím"],
        ],
        [4.2, 5.6, 7.0],
    )

    add_sub_heading(doc, "3.1. Kiến trúc 6 Màn hình Chính & 2 Cửa sổ Nổi Desktop")
    add_bullet(doc, "Trang 1 — Dashboard Buồng lái (D2): ", "4 thẻ KPI, 3 việc quan trọng nhất (MITs), 5 nút cảm xúc J1, Xếp chồng thẻ Mốc 3D (A3), Biểu đồ Radar 5 mảng cuộc sống (LF1) và Tường Chiến Thắng (WJ1).")
    add_bullet(doc, "Trang 2 — Lịch, Âm lịch & Timeline (L1 + AL1 + V2): ", "Lịch tháng bắt đầu Thứ Hai có ngày Âm lịch UTC+7 ở góc mỗi ô, cột chi tiết bên phải, chế độ Timeline dự án 2 tuần và Nhập/Xuất .ics.")
    add_bullet(doc, "Trang 3 — Kế hoạch Ngày (N1): ", "Dải nhảy 7 ngày (DS3), dải cảnh báo quá tải (WR1), thanh dung lượng tải (W3), danh sách AFFiNE Rich Card và Trục giờ Timebox 08:00–20:00.")
    add_bullet(doc, "Trang 4 — Kế hoạch Tuần 2×2 & Đang chờ ai (WA1): ", "Ma trận Eisenhower 2×2 (Làm ngay, Lên lịch, Ủy thác, Loại bỏ), bãi đậu #someday (PK2) và bộ lọc theo dõi người đang chờ phản hồi kèm đếm số ngày.")
    add_bullet(doc, "Trang 5 — Ghi chú Block & Reading List (K1): ", "Breadcrumb gập (#415), trình soạn Block có Slash Menu (/), thanh định dạng trượt (#076/#437), kéo-thả tệp (#432 + Lightbox AT1), [[Backlinks]] (LK1), Reading List (BM1) và đồng bộ Markdown 2 chiều (X4).")
    add_bullet(doc, "Trang 6 — Mốc Quan trọng, Thói quen & Thành tích: ", "4 loại Mốc + AI Chia lộ trình ngược (BP1), Habit Heatmap 5 tuần (H3), XP/Huy hiệu (G3), Tường Chiến Thắng xuất CV và nút xuất PDF A4 Executive (PD2).")
    add_bullet(doc, "2 Cửa sổ Nổi Tauri v2: ", "Spotlight Ghi nhanh toàn cục (Q1 — Ctrl+Shift+Space) và Widget Pomodoro luôn nổi 56×56px tự nở mượt khi rê chuột (ZM3), điều khiển từ Silent System Tray (SP3).")

    # -------------------------------------------------------------------------
    # CHUONG 4: DAC TA YEU CAU FR & NFR
    # -------------------------------------------------------------------------
    add_chapter_heading(doc, "4", "Đặc tả Yêu cầu Chức năng (FR) & Phi chức năng (NFR)")
    add_sub_heading(doc, "4.1. Bảng 15 Yêu cầu Chức năng (FR-001 – FR-015)")
    add_styled_table(
        doc,
        ["Mã", "Tóm tắt Chức năng", "Ưu tiên", "Mốc"],
        [
            ["FR-001", "CRUD công việc inline, trạng thái, ưu tiên P1–P4, Eisenhower 2×2, ước lượng phút, tag màu & gắn Mốc.", "Must", "v0.1"],
            ["FR-002", "Nhập nhanh cú pháp thông minh (!P1 @Mốc ~60m #tag) tại trang Ngày, MessageBox và Spotlight Ctrl+Shift+Space.", "Must", "v0.1 / v0.4"],
            ["FR-003", "Kế hoạch Ngày: dải nhảy 7 ngày, thanh dung lượng tải, dời việc dở hôm qua, cảnh báo quá tải & Timebox.", "Must", "v0.1–v0.2"],
            ["FR-004", "Kế hoạch Tuần Eisenhower 2×2, bãi đậu #someday và bộ lọc Đang chờ phản hồi (@NgườiLiênQuan).", "Must", "v0.1–v0.2"],
            ["FR-005", "Dashboard Buồng lái đầu ngày: 4 KPI, 1–3 MITs, Card Stack 3D Mốc, Radar 5 mảng cuộc sống & Win Jar.", "Must", "v0.2"],
            ["FR-006", "Lịch Tháng bắt đầu Thứ Hai + Âm lịch Việt Nam UTC+7, Timeline dự án 2 tuần và nhập/xuất .ics.", "Must", "v0.2"],
            ["FR-007", "4 loại Mốc quan trọng, luật lặp lại (X3), nhắc hạn Windows Toast (X2) và AI Chia lộ trình ngược (BP1).", "Must", "v0.1–v0.3"],
            ["FR-008", "Ghi chú Block, Slash Menu, [[Backlinks]], đính kèm tệp/ảnh, Reading List, Daily Note 08:00 & Markdown 2 chiều.", "Must", "v0.2–v0.3"],
            ["FR-009", "AI Review & Chat (Strict Mentor), điểm 0–100, Áp dụng 1-click, tách bước nhỏ, Token Guard & Heuristic offline.", "Must", "v0.1 / v0.3"],
            ["FR-010", "Pomodoro gắn thẻ công việc, Widget nổi 56px tự nở (ZM3) và âm thanh Crisp Pop 60ms.", "Should", "v0.2 / v0.4"],
            ["FR-011", "Habit Heatmap 5 tuần, Cảm xúc 5 mức + Năng lượng 1–5, XP/Huy hiệu & Tường Chiến Thắng xuất CV.", "Should", "v0.3–v0.4"],
            ["FR-012", "Xuất báo cáo tổng hợp PDF 1 trang A4 Executive (tiến độ tuần/tháng, Mốc, điểm AI).", "Should", "v0.4"],
            ["FR-013", "Silent System Tray, phím tắt chuẩn (Ctrl+K, Ctrl+1..6...) và nhập giọng nói Tiếng Việt 2 chế độ.", "Should", "v0.2 / v0.4"],
            ["FR-014", "Cài đặt Slide-Over, Theme Studio (#479 HSV Picker), tự chuyển Đêm 19:00 và Song ngữ VI/EN.", "Must", "v0.1 / v0.4"],
            ["FR-015", "Auto-snapshot SQLite 14 ngày, Thùng rác 30 ngày và Xuất/Nhập gói khôi phục .planflow.zip.", "Must", "v0.4"],
        ],
        [1.8, 10.6, 1.9, 2.5],
    )

    add_sub_heading(doc, "4.2. Chỉ tiêu Phi chức năng Bắt buộc (NFR-001 – NFR-006)")
    add_styled_table(
        doc,
        ["Mã", "Hạng mục", "Chỉ tiêu đo lường"],
        [
            ["NFR-001", "Hiệu năng", "Khởi động lạnh Windows < 1.5s; thao tác CRUD cục bộ P95 < 50ms; Heuristic AI chạy < 20ms với 500 việc."],
            ["NFR-002", "Offline-First", "100% tính năng cốt lõi (ghi chú, kế hoạch, lịch âm, mốc, thói quen, Pomodoro, Heuristic) hoạt động không cần Internet."],
            ["NFR-003", "Bảo mật", "API key mã hóa bằng Windows DPAPI; 100% truy vấn SQL dùng parameterized queries; không telemetry ngầm."],
            ["NFR-004", "Toàn vẹn dữ liệu", "SQLite WAL + foreign_keys=ON + migration bọc transaction; tự snapshot 14 ngày và khôi phục .planflow.zip nguyên vẹn."],
            ["NFR-005", "Khả năng truy cập", "Đọc rõ trên cả M1/NG1, 0% Emoji UI, điều hướng bàn phím đầy đủ, hỗ trợ prefers-reduced-motion."],
            ["NFR-006", "Khả năng mở rộng", "6 module Rust kiểm định tự động bằng architecture_tests; 0 cảnh báo Clippy; schema có sẵn UUID v4 + timestamps."],
        ],
        [2.0, 3.2, 11.6],
    )

    # -------------------------------------------------------------------------
    # CHUONG 5: LUAT NGHIEP VU & CA SU DUNG
    # -------------------------------------------------------------------------
    add_chapter_heading(doc, "5", "6 Luật Nghiệp vụ Cốt lõi (BR) & 12 Ca Sử dụng (UC)")
    add_callout(
        doc,
        "Điểm khác biệt cốt lõi của PlanFlow — Luật BR-002 (Manual Override Lock)",
        "Khi bạn tự sửa tay độ ưu tiên, góc Eisenhower, số phút ước lượng hoặc trạng thái của một công việc, "
        "hệ thống tự bật bit khóa tương ứng trong cột manual_override_mask. Mọi lần chạy AI Review về sau "
        "tuyệt đối không thể tự ghi đè giá trị đó (tầng Domain chặn cứng với lỗi Conflict); AI chỉ hiển thị "
        "đề xuất kèm lý do để bạn chủ động bấm 'Áp dụng 1-click' hoặc mở khóa tay.",
    )
    add_styled_table(
        doc,
        ["Mã luật", "Tên luật", "Quy định chi tiết & Xử lý vi phạm"],
        [
            ["BR-001", "Hợp lệ Công việc & MIT", "Tiêu đề không rỗng (<= 200 ký tự); estimate_minutes trong [1..1440]; tối đa 3 MITs/ngày → Trả DomainError::Validation."],
            ["BR-002", "Khóa Sửa Tay", "Sửa tay bật bitmask manual_override_mask (Bit 0: priority, Bit 1: quadrant, Bit 2: estimate, Bit 3: schedule, Bit 4: status). AI không được tự ghi đè."],
            ["BR-003", "AI Suggest-Only & Token Guard", "Kiểm tra ngân sách token (CS1) trước khi gọi LLM; khi mất mạng, chưa có key hoặc vượt ngưỡng → tự chuyển êm sang Heuristic Rust thuần, không crash."],
            ["BR-004", "Xóa mềm & Thùng rác 30d", "Xóa WorkItem/Milestone/Note chỉ gán deleted_at_utc; tự dọn vĩnh viễn sau 30 ngày, cho phép khôi phục nguyên trạng bất cứ lúc nào."],
            ["BR-005", "Tự chuyển Đêm 19:00", "Tự đổi M1 → NG1 từ 19:00–05:59 giờ máy nếu bật tự động; luôn tôn trọng lựa chọn khóa tay trong Theme Studio."],
            ["BR-006", "Quyền riêng tư Tuyệt đối", "Không gửi dữ liệu ra ngoài trừ khi người dùng chủ động gọi AI; API key không bao giờ xuất hiện trong log, SQLite hay file .planflow.zip."],
        ],
        [1.9, 3.8, 11.1],
    )

    add_sub_heading(doc, "5.1. Tổng hợp 12 Ca Sử dụng Chính (UC-001 – UC-012)")
    add_bullet(doc, "UC-001 — Tạo & Lập kế hoạch công việc ngày: ", "Nhập nhanh bằng cú pháp tự nhiên !P1 @Mốc ~90m #tag, kiểm tra BR-001 và cập nhật ngay thanh dung lượng ngày.")
    add_bullet(doc, "UC-002 — Sửa tay trực tiếp & Khóa AI: ", "Đổi chip ưu tiên / −/+ 15m ngay trên thẻ → bật bit khóa BR-002, hiện biểu tượng 🔒 Manual.")
    add_bullet(doc, "UC-003 — AI Review (Strict Mentor) & Áp dụng 1-Click: ", "Kiểm tra Token Guard → gọi LLM hoặc fallback Heuristic → chấm điểm 0–100 + đề xuất có lọc khóa BR-002.")
    add_bullet(doc, "UC-004 — Lập kế hoạch Tuần 2×2 & Đang chờ ai: ", "Kéo thả giữa 4 ô Eisenhower / #someday; gắn @NgườiLiênQuan ở ô Ủy thác để theo dõi số ngày chờ.")
    add_bullet(doc, "UC-005 — Quản lý Mốc, Âm lịch & AI Chia lộ trình ngược: ", "Tạo 4 loại Mốc, xem lịch Âm UTC+7, bấm AI sinh chuỗi việc con theo mốc ngược và sửa tay trước khi lưu.")
    add_bullet(doc, "UC-006 — Ghi chú Block, Backlinks & Markdown 2 chiều: ", "Soạn Block, gắn [[Tên Ghi Chú]] cập nhật note_links, đồng bộ 2 chiều ra thư mục file .md giữ frontmatter id.")
    add_bullet(doc, "UC-007 — Daily Note 08:00 & Windows Toast: ", "Scheduler tự sinh trang Daily Note lúc 08:00 và gửi thông báo Windows trước hạn Mốc (7d/3d/1d/2h).")
    add_bullet(doc, "UC-008 — Spotlight toàn cục & Giọng nói Tiếng Việt: ", "Nhấn Ctrl+Shift+Space ở mọi cửa sổ Windows, nhập nhanh hoặc đọc tiếng Việt lưu ngay vào Inbox.")
    add_bullet(doc, "UC-009 — Pomodoro gắn thẻ & Widget nổi 56px: ", "Chạy phiên 25m, tự thu nhỏ thành vòng tròn 56px nổi góc màn hình, phát tiếng Crisp Pop khi xong.")
    add_bullet(doc, "UC-010 — Thói quen, Cảm xúc, XP & Win Jar: ", "Tick Heatmap 5 tuần, thả cảm xúc lvloper, tích XP/huy hiệu và ghim thành tựu xuất tóm tắt CV.")
    add_bullet(doc, "UC-011 — Xuất PDF 1 trang A4 Executive & .ics: ", "Xuất báo cáo tiến độ tuần/tháng ra PDF A4 và xuất/nhập lịch chuẩn RFC 5545 (.ics).")
    add_bullet(doc, "UC-012 — Snapshot 14 ngày, Thùng rác 30 ngày & .planflow.zip: ", "Tự sao lưu SQLite Online Backup hằng ngày, đóng gói & khôi phục .planflow.zip (không dính API key).")

    # -------------------------------------------------------------------------
    # CHUONG 6: KIEN TRUC PHAN MEM (RUST + TAURI V2)
    # -------------------------------------------------------------------------
    add_chapter_heading(doc, "6", "Kiến trúc Phần mềm: Rust Clean Modular Monolith + Tauri v2")
    add_paragraph(
        doc,
        "PlanFlow kế thừa trực tiếp chuẩn kiến trúc của workspace F:\\Work\\dev (ADR-0001 & ADR-0006): "
        "tách nghiệp vụ thành 6 Vertical Modules độc lập trong một Rust Cargo Workspace duy nhất, gắn với "
        "Tauri v2 (src-tauri/) làm Desktop Host mỏng và React 19 + Tailwind CSS cho tầng trình diễn.",
    )
    add_code_block(
        doc,
        [
            "PlanFlow.exe (Tauri v2 Desktop Process)",
            "├── Frontend WebView2 (React 19 + TypeScript + Tailwind + Motion + Zustand)",
            "│     ├── Main Window (6 Trang chính + Slide-Over Settings ST3)",
            "│     ├── Spotlight Window (Q1 — Ctrl+Shift+Space)",
            "│     └── Floating Pomodoro Widget (ZM3 — 56px morphing)",
            "├── src-tauri/ (Thin Composition Root — Typed IPC, System Tray SP3, Scheduler)",
            "└── crates/ (Rust Cargo Workspace — Clean Architecture + Modular Monolith)",
            "      ├── building_blocks/domain     [0 external crates: DomainError, Clock]",
            "      └── modules/<6 modules>/{domain, application, infrastructure}",
            "            ├── tasks            (WorkItems, MITs, Eisenhower, WA1, Pomodoro, BR-002)",
            "            ├── notes            (Block Notes, Backlinks, Reading List, Markdown 2-way)",
            "            ├── milestones       (4 loại Mốc, Âm lịch UTC+7, Timeline, .ics)",
            "            ├── habits           (Heatmap 5w, Mood J1, XP/Badges, Win Jar, Radar)",
            "            ├── ai_review        (Strict Mentor, AiCompletionProvider, Token Guard, Heuristic)",
            "            └── settings_backup  (Theme, DPAPI Keystore, Snapshot 14d, .planflow.zip, PDF A4)",
        ],
    )
    add_sub_heading(doc, "6.1. Quy tắc Phụ thuộc (Kiểm định Tự động bằng Architecture Tests)")
    add_bullet(doc, "Lớp Domain (*_domain & building_blocks/domain): ", "0 crate phụ thuộc ngoài (thuần std Rust). Chứa Entity, State Machine, luật BR-xxx và Repository Port trait.")
    add_bullet(doc, "Lớp Application (*_application): ", "Chỉ phụ thuộc Domain + serde nhẹ. Cấm tuyệt đối rusqlite, tauri, reqwest, windows-sys hay bất kỳ *_infrastructure crate nào.")
    add_bullet(doc, "Cô lập giữa 6 Module: ", "Module A không bao giờ được import domain hay infrastructure của Module B; chỉ gọi qua Public Trait (<Module>ModuleApi) hoặc Domain Events.")
    add_bullet(doc, "Cấm Panic trong Production: ", "Cấu hình workspace lints: unsafe_code = forbid, unwrap_used = deny, expect_used = deny; mọi lỗi trả tường minh qua DomainResult<T> và ánh xạ sang ApiError { code, message, kind } ở tầng Tauri IPC.")

    # -------------------------------------------------------------------------
    # CHUONG 7: CO SO DU LIEU SQLITE SYNC-READY & BAO MAT
    # -------------------------------------------------------------------------
    add_chapter_heading(doc, "7", "Thiết kế Cơ sở Dữ liệu SQLite Sync-Ready & Bảo mật")
    add_paragraph(
        doc,
        "Toàn bộ dữ liệu nằm gọn trong tệp SQLite cục bộ planflow.db chạy chế độ WAL (PRAGMA journal_mode = WAL; "
        "PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000). Mọi bảng nghiệp vụ đều mang sẵn bộ 3 cột đồng bộ "
        "(id UUID v4, updated_at_utc, deleted_at_utc) để sẵn sàng mở rộng Cloud Sync mà không phải đập bỏ dữ liệu cũ.",
    )
    add_styled_table(
        doc,
        ["Nhóm bảng", "Tên bảng SQLite", "Vai trò & Cột trọng tâm"],
        [
            ["Công việc & Pomodoro", "work_items, tags, work_item_tags, pomodoro_sessions", "Lưu việc ngày/tuần, priority, quadrant, is_mit, estimate_minutes, waiting_for_person, manual_override_mask (BR-002), phiên Pomodoro."],
            ["Mốc & Lịch", "milestones, recurrence_rules", "Lưu 4 loại Mốc (deadline/annual/okr/learning), target_date, is_lunar (Âm lịch), progress_pct và luật lặp X3."],
            ["Ghi chú & Đính kèm", "notes, note_links, attachments, reading_items", "Lưu nội dung Markdown/Block, daily_date (RT3), external_md_path + content_hash (đồng bộ 2 chiều X4), liên kết ngược [[Backlinks]]."],
            ["Thói quen & Thành tích", "habits, habit_logs, mood_logs, win_entries, user_xp_ledger", "Lưu chuỗi thói quen 5 tuần, 5 mảng Radar cuộc sống, cảm xúc 1–5 + năng lượng 1–5, Tường Chiến Thắng & điểm XP."],
            ["Trợ lý AI & Chi phí", "ai_reviews, ai_suggestions, ai_token_usage, ai_chat_messages", "Lưu lịch sử chấm điểm 0–100, đề xuất 1-click có cờ respects_manual_lock và bộ đếm prompt/completion tokens + chi phí ước tính (CS1)."],
            ["Hệ thống & Backup", "app_settings, backup_history, schema_migrations", "Lưu cấu hình theme/ngôn ngữ, lịch sử snapshot 14 ngày và phiên bản migration tiến thuận (chạy trong transaction)."],
        ],
        [3.3, 5.2, 8.3],
    )

    add_callout(
        doc,
        "Kiến trúc Bảo mật API Key — Windows DPAPI (ADR-0002)",
        "API key của Gemini / OpenAI / OpenRouter tuyệt đối không lưu plaintext trong SQLite, JSON hay biến môi trường lộ. "
        "Ứng dụng gọi trực tiếp Windows DPAPI (CryptProtectData với phạm vi CurrentUser) để mã hóa khóa gắn chặt với tài khoản "
        "Windows hiện tại. Khi xuất gói sao lưu .planflow.zip, dữ liệu khóa mã hóa bị loại bỏ hoàn toàn.",
    )

    # -------------------------------------------------------------------------
    # CHUONG 8: PHU THUOC & BAN QUYEN MO
    # -------------------------------------------------------------------------
    add_chapter_heading(doc, "8", "Kiểm toán Phụ thuộc & Giấy phép Mã nguồn Mở")
    add_paragraph(
        doc,
        "PlanFlow tuân thủ nghiêm chính sách chỉ sử dụng thư viện và component nguồn mở thân thiện thương mại "
        "(MIT / Apache-2.0 / OFL-1.1), không phụ thuộc gói trả phí hay giấy phép hạn chế:",
    )
    add_styled_table(
        doc,
        ["Nhóm", "Thư viện / Crate chính", "Giấy phép", "Vai trò"],
        [
            ["Rust Backend", "rusqlite (bundled), serde, serde_json, uuid, chrono, reqwest (rustls), windows-sys, zip, notify, toml", "MIT / Apache-2.0", "SQLite nhúng, DTO/IPC, UUID v4, Lịch Âm/.ics, gọi LLM, DPAPI, Backup zip, Architecture Tests."],
            ["Desktop Host", "tauri v2 + plugins (global-shortcut, notification, dialog, fs)", "MIT / Apache-2.0", "Cửa sổ WebView2 nhẹ, System Tray SP3, Spotlight Q1, Pomodoro ZM3, Windows Toast X2."],
            ["Frontend Core", "react 19, typescript, vite, tailwindcss, zustand, motion, @tauri-apps/api", "MIT / Apache-2.0", "Giao diện phản hồi nhanh, quản lý state gọn, hiệu ứng mượt 260ms."],
            ["Icon & Phông", "@solar-icons/react, @fontsource/ibm-plex-sans, @fontsource/ibm-plex-mono", "MIT / OFL-1.1", "Bộ icon Solar Bold Duotone (0% Emoji) và phông chữ Việt hóa đóng gói 100% offline."],
            ["UI Components", "3 Uiverse.io (zanina-yassine, vinodjangid07, lvloper) + 7 Lucian UX/UI (#432, #431, #479, #076, #437, #415, #449)", "MIT", "Micro-interactions đã chốt qua 16 vòng; bắt buộc giữ comment credit MIT ở đầu file."],
        ],
        [2.7, 6.7, 2.4, 5.0],
    )

    # -------------------------------------------------------------------------
    # CHUONG 9: LO TRINH 4 PHIEN BAN & KIEM THU
    # -------------------------------------------------------------------------
    add_chapter_heading(doc, "9", "Lộ trình Phát triển 4 Mốc (v0.1 → v0.4) & Kiểm thử")
    add_styled_table(
        doc,
        ["Phiên bản", "Trọng tâm bàn giao", "Tiêu chí hoàn tất (Exit Criteria)"],
        [
            ["v0.1\nMVP Chạy Thật", "Khởi tạo Rust Cargo Workspace + Tauri v2 + React 19; Kế hoạch Ngày (N1), Tuần 2×2 (WA1, PK2), Mốc cơ bản, nhập nhanh W1, khóa sửa tay BR-002, AI Heuristic offline, theme M1/NG1, 0% Emoji.", "Chạy mượt npx tauri dev trên Windows; 0 cảnh báo Clippy; pass TC-001..TC-007, TC-012, TC-015."],
            ["v0.2\nLịch & Ghi chú", "Dashboard Buồng lái (D2, MITs, A3 Card Stack, J1 Mood), Lịch Tháng + Âm lịch UTC+7 (AL1), Timeline 2 tuần (V2), xuất/nhập .ics, Ghi chú Block (K1) + [[Backlinks]] + Reading List + Command Palette Ctrl+K + Pomodoro thẻ (W2).", "Pass TC-008..TC-010, TC-017; toàn bộ 6 màn hình đạt tương phản chuẩn trên cả M1 và NG1."],
            ["v0.3\nAI & Đồng bộ MD", "Mã hóa API key bằng Windows DPAPI, AI đa nhà cung cấp (Gemini, OpenAI/OpenRouter, Ollama) + Token Guard (CS1), AI Chia lộ trình ngược (BP1), tách bước (X5), đồng bộ Markdown 2 chiều (X4), Daily Note 08:00 (RT3), Habits 5 tuần (H3) & Win Jar.", "Pass TC-011, TC-013, TC-016, TC-020; xác nhận 0 plaintext key trên đĩa."],
            ["v0.4\nDesktop Hoàn thiện", "Silent System Tray (SP3), Spotlight Q1 (Ctrl+Shift+Space) + Voice VI (VO3), Widget Pomodoro nổi 56px (ZM3), Slide-Over Settings (ST3) + Theme Studio (#479), Song ngữ VI/EN, PDF 1 trang A4 Executive (PD2), Snapshot 14d + Thùng rác 30d + .planflow.zip, đóng gói .msi.", "Pass 20/20 TC-001..TC-020; pass prefers-reduced-motion; build thành công bộ cài PlanFlow.msi."],
        ],
        [2.4, 8.6, 5.8],
    )

    add_sub_heading(doc, "9.1. Chiến lược Kiểm thử 3 Tầng (20 Test Cases: TC-001 – TC-020)")
    add_bullet(doc, "Tầng 1 — Architecture Fitness Tests (TC-001): ", "Chạy tự động trong cargo test --workspace, quét toàn bộ Cargo.toml để chặn mọi vi phạm Dependency Rule ngay lúc build.")
    add_bullet(doc, "Tầng 2 — Unit Tests (TC-002..TC-005, TC-007, TC-008, TC-012, TC-013, TC-015): ", "Kiểm tra luật BR-001/BR-002, parser cú pháp nhanh, bộ lọc WA1, thuật toán Âm lịch UTC+7, RustHeuristicEngine và TokenGuard bằng FixedClock (chạy mili-giây, không I/O).")
    add_bullet(doc, "Tầng 3 — Integration Tests (TC-006, TC-009..TC-011, TC-014, TC-016..TC-020): ", "Kiểm tra SQLite WAL + migration idempotent, xuất/nhập .ics, Backlinks & Markdown 2 chiều, Spotlight capture, Heatmap 5 tuần, Pomodoro, Thùng rác 30d, .planflow.zip và vòng mã hóa/giải mã DPAPI Windows.")

    # -------------------------------------------------------------------------
    # CHUONG 10: CI/CD WORKFLOWS & TAI SU DUNG TEMPLATE RUST
    # -------------------------------------------------------------------------
    add_chapter_heading(doc, "10", "Hệ thống CI/CD Workflows & Tái sử dụng Nền tảng Rust")
    add_paragraph(
        doc,
        "Song song với bộ tài liệu PlanFlow, toàn bộ hạ tầng chuẩn hóa Rust và 7 GitHub Actions Workflows đã "
        "được dựng sẵn trong workspace F:\\Work\\dev để dùng ngay cho PlanFlow và tái sử dụng cho mọi dự án Rust sau này:",
    )
    add_styled_table(
        doc,
        ["Phạm vi", "Workflow (.github/workflows/)", "Nhiệm vụ tự động hóa"],
        [
            ["PlanFlow", "ci.yml", "Kiểm tra link tài liệu, chạy Rust (fmt, clippy -D warnings, cargo test gồm DPAPI trên Windows) và Frontend (typecheck, build)."],
            ["PlanFlow", "security-audit.yml", "Chặn file .env*/.db lọt Git, quét lỗ hổng RustSec (cargo audit) & npm audit mức high+ hằng tuần."],
            ["PlanFlow", "release-windows.yml", "Chạy full Quality Gate, đóng gói bộ cài Windows Tauri v2 (.exe/.msi), tạo SHA256SUMS và Draft GitHub Release khi gắn tag v*.*.*."],
            ["Template Rust", "ci.yml • security-audit.yml • release.yml", "Bộ CI/Security/Release đa nền tảng (Windows + Linux) nằm sẵn trong templates/rust-clean-modular/ cho mọi dự án Rust mới."],
            ["Workspace Hub", "workspace-ci.yml", "Kiểm tra định kỳ cả 2 template (.NET 8 & Rust), chạy thử scripts/new-project.ps1 và xác thực liên kết tài liệu toàn workspace."],
        ],
        [2.8, 4.9, 9.1],
    )

    add_sub_heading(doc, "10.1. Tạo Dự án Rust Mới từ Template Tái sử dụng của Workspace")
    add_paragraph(
        doc,
        "Bất kỳ khi nào bạn muốn tạo một dự án Rust mới (Desktop Tauri, Web API Axum, CLI hay Worker) theo đúng "
        "chuẩn Clean Architecture + Modular Monolith + Architecture Tests + CI/CD, chỉ cần chạy 1 lệnh PowerShell "
        "từ thư mục gốc F:\\Work\\dev:",
    )
    add_code_block(
        doc,
        [
            r'.\scripts\new-project.ps1 -ProjectName "TenDuAnMoi" -Template "rust-clean-modular" -InitGit',
            r'cd .\projects\TenDuAnMoi',
            r'cargo fmt --all -- --check',
            r'cargo clippy --workspace --all-targets -- -D warnings',
            r'cargo test --workspace',
        ],
    )

    add_callout(
        doc,
        "Quy tắc Bắt buộc (Workflow-First & Docs-Sync) & Cập nhật File Word",
        "Mỗi khi phát triển chức năng mới cho PlanFlow, bắt buộc đọc và làm rõ luồng workflow (User Workflow, "
        "Data/IPC Flow, CI/CD) trước khi viết code, đồng thời cập nhật đồng bộ toàn bộ tài liệu Markdown trong docs/. "
        "Sau đó chạy 'python scripts/generate-project-doc.py' để xuất lại bản Word mới nhất tại "
        "docs/exports/PlanFlow_Tai_Lieu_Tong_Quan_Du_An.docx (được .gitignore loại trừ khỏi Git).",
    )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(output_path))


if __name__ == "__main__":
    project_root = Path(__file__).resolve().parent.parent
    out_file = project_root / "docs" / "exports" / "PlanFlow_Tai_Lieu_Tong_Quan_Du_An.docx"
    build_document(out_file)
    print(f"GENERATED_DOCX_OK: {out_file}")
