from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.shared import Inches, Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.enum.style import WD_STYLE_TYPE


OUT = r"D:\DOANTOTNGHIEP\Bao_cao_de_xuat_mo_hinh_LLM_Transformer.docx"


def set_cell_shading(cell, fill):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = tcPr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tcPr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_margins(cell, top=100, start=120, bottom=100, end=120):
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    tcMar = tcPr.first_child_found_in("w:tcMar")
    if tcMar is None:
        tcMar = OxmlElement("w:tcMar")
        tcPr.append(tcMar)
    for m, v in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tcMar.find(qn(f"w:{m}"))
        if node is None:
            node = OxmlElement(f"w:{m}")
            tcMar.append(node)
        node.set(qn("w:w"), str(v))
        node.set(qn("w:type"), "dxa")


def set_table_borders(table, color="D9D9D9", size="6"):
    tbl = table._tbl
    tblPr = tbl.tblPr
    borders = tblPr.first_child_found_in("w:tblBorders")
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        tblPr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        tag = f"w:{edge}"
        element = borders.find(qn(tag))
        if element is None:
            element = OxmlElement(tag)
            borders.append(element)
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), size)
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), color)


def set_repeat_table_header(row):
    trPr = row._tr.get_or_add_trPr()
    tblHeader = OxmlElement("w:tblHeader")
    tblHeader.set(qn("w:val"), "true")
    trPr.append(tblHeader)


def set_cell_text(cell, text, bold=False, color=None, size=10.5, align=None):
    cell.text = ""
    p = cell.paragraphs[0]
    if align is not None:
        p.alignment = align
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.line_spacing = 1.05
    r = p.add_run(text)
    r.bold = bold
    r.font.name = "Aptos"
    r.font.size = Pt(size)
    if color:
        r.font.color.rgb = RGBColor.from_string(color)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    set_cell_margins(cell)


def add_hyperlink(paragraph, text, url):
    part = paragraph.part
    r_id = part.relate_to(url, "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink", is_external=True)
    hyperlink = OxmlElement("w:hyperlink")
    hyperlink.set(qn("r:id"), r_id)
    new_run = OxmlElement("w:r")
    rPr = OxmlElement("w:rPr")
    color = OxmlElement("w:color")
    color.set(qn("w:val"), "0563C1")
    rPr.append(color)
    underline = OxmlElement("w:u")
    underline.set(qn("w:val"), "single")
    rPr.append(underline)
    new_run.append(rPr)
    t = OxmlElement("w:t")
    t.text = text
    new_run.append(t)
    hyperlink.append(new_run)
    paragraph._p.append(hyperlink)
    return hyperlink


def add_bullet(doc, text, level=0):
    p = doc.add_paragraph(style="List Bullet" if level == 0 else "List Bullet 2")
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.line_spacing = 1.12
    p.add_run(text)
    return p


def add_number(doc, text):
    p = doc.add_paragraph(style="List Number")
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.line_spacing = 1.12
    p.add_run(text)
    return p


def add_para(doc, text="", bold_lead=None):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(7)
    p.paragraph_format.line_spacing = 1.15
    if bold_lead and text.startswith(bold_lead):
        r = p.add_run(bold_lead)
        r.bold = True
        p.add_run(text[len(bold_lead):])
    else:
        p.add_run(text)
    return p


def add_heading(doc, text, level=1):
    p = doc.add_heading(text, level=level)
    p.paragraph_format.keep_with_next = True
    return p


def add_code_block(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Inches(0.25)
    p.paragraph_format.right_indent = Inches(0.25)
    p.paragraph_format.space_before = Pt(3)
    p.paragraph_format.space_after = Pt(9)
    p.paragraph_format.line_spacing = 1.05
    r = p.add_run(text)
    r.font.name = "Consolas"
    r.font.size = Pt(9.5)
    r.font.color.rgb = RGBColor(40, 40, 40)
    return p


def add_model_table(doc):
    table = doc.add_table(rows=1, cols=4)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    widths = [1.45, 1.65, 2.25, 1.65]
    headers = ["Mô hình", "Vai trò", "Ưu điểm", "Vị trí sử dụng"]
    for i, h in enumerate(headers):
        table.columns[i].width = Inches(widths[i])
        set_cell_text(table.rows[0].cells[i], h, bold=True, color="FFFFFF", size=10, align=WD_ALIGN_PARAGRAPH.CENTER)
        set_cell_shading(table.rows[0].cells[i], "1F4E79")
    set_repeat_table_header(table.rows[0])
    rows = [
        ("XLM-RoBERTa-base", "Transformer chính", "Đa ngôn ngữ, phù hợp tiếng Việt và tiếng Anh; dễ fine-tune cho phân loại và NER.", "Mô hình sản xuất"),
        ("PhoBERT-base", "Mô hình đối chứng", "Tập trung tiếng Việt; dùng để so sánh trên dữ liệu tiếng Việt.", "Thực nghiệm"),
        ("Qwen2.5-7B-Instruct", "LLM bổ trợ", "Hiểu hướng dẫn, sinh JSON, xử lý tài liệu khó và metadata thiếu.", "Fallback có kiểm soát"),
        ("SCImago CSV", "Nguồn dữ liệu xếp hạng", "Tra Q theo ISSN và năm; có thể kiểm tra và cập nhật.", "Không phải mô hình AI"),
    ]
    for ri, row in enumerate(rows):
        cells = table.add_row().cells
        for i, value in enumerate(row):
            set_cell_text(cells[i], value, size=9.4)
            if ri % 2 == 1:
                set_cell_shading(cells[i], "F4F7FA")
    set_table_borders(table)
    doc.add_paragraph().paragraph_format.space_after = Pt(2)
    return table


def add_pipeline_table(doc):
    table = doc.add_table(rows=1, cols=3)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    widths = [0.65, 2.35, 4.0]
    headers = ["Bước", "Thành phần", "Kết quả"]
    for i, h in enumerate(headers):
        table.columns[i].width = Inches(widths[i])
        set_cell_text(table.rows[0].cells[i], h, bold=True, color="FFFFFF", size=10, align=WD_ALIGN_PARAGRAPH.CENTER)
        set_cell_shading(table.rows[0].cells[i], "1F4E79")
    set_repeat_table_header(table.rows[0])
    rows = [
        ("1", "Link, PDF hoặc DOCX", "Nhận nguồn minh chứng từ người dùng hoặc quản lý."),
        ("2", "Bộ đọc tài liệu", "Tách văn bản từ HTML, PDF hoặc DOCX; OCR là phương án bổ sung cho file scan."),
        ("3", "XLM-R phân loại", "Xác định bài báo tạp chí, hội thảo, sách, giáo trình, luận án hoặc loại khác."),
        ("4", "XLM-R NER", "Trích xuất tiêu đề, tác giả, DOI, ISSN, tạp chí và năm xuất bản."),
        ("5", "LLM fallback", "Bổ sung hoặc chuẩn hóa trường thiếu khi độ tin cậy của mô hình chính thấp."),
        ("6", "ISSN và SCImago", "Đối chiếu tạp chí với dữ liệu xếp hạng theo năm để lấy Q1, Q2, Q3 hoặc Q4."),
        ("7", "Rule engine", "Áp dụng luật quy đổi theo loại hoạt động, Q, năm và các điều kiện nghiệp vụ."),
        ("8", "Kết quả kê khai", "Lưu metadata, nguồn đối chiếu, độ tin cậy, số giờ và trạng thái duyệt."),
    ]
    for ri, row in enumerate(rows):
        cells = table.add_row().cells
        for i, value in enumerate(row):
            set_cell_text(cells[i], value, size=9.4, align=WD_ALIGN_PARAGRAPH.CENTER if i == 0 else None)
            if ri % 2 == 1:
                set_cell_shading(cells[i], "F4F7FA")
    set_table_borders(table)
    return table


def add_footer(section):
    footer = section.footer
    p = footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(4)
    r = p.add_run("Hệ thống quản lý giờ làm việc tiêu chuẩn  |  ")
    r.font.name = "Aptos"
    r.font.size = Pt(8.5)
    r.font.color.rgb = RGBColor(100, 100, 100)
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), "PAGE")
    p._p.append(fld)


def main():
    doc = Document()
    sec = doc.sections[0]
    sec.top_margin = Inches(0.7)
    sec.bottom_margin = Inches(0.65)
    sec.left_margin = Inches(0.8)
    sec.right_margin = Inches(0.8)
    add_footer(sec)

    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = "Aptos"
    normal.font.size = Pt(10.8)
    normal.font.color.rgb = RGBColor(25, 25, 25)
    normal.paragraph_format.space_after = Pt(7)
    normal.paragraph_format.line_spacing = 1.15
    for name, size in (("Title", 22), ("Heading 1", 15), ("Heading 2", 12.5), ("Heading 3", 11.2)):
        st = styles[name]
        st.font.name = "Aptos Display" if name == "Title" else "Aptos"
        st.font.size = Pt(size)
        st.font.color.rgb = RGBColor(0, 0, 0)
        st.font.bold = True
    styles["Title"].paragraph_format.space_after = Pt(8)
    styles["Heading 1"].paragraph_format.space_before = Pt(14)
    styles["Heading 1"].paragraph_format.space_after = Pt(6)
    styles["Heading 2"].paragraph_format.space_before = Pt(10)
    styles["Heading 2"].paragraph_format.space_after = Pt(4)

    title = doc.add_paragraph(style="Title")
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.add_run("Đề xuất mô hình LLM và Transformer cho hệ thống quản lý giờ làm việc tiêu chuẩn")
    sub = doc.add_paragraph()
    sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    sub.paragraph_format.space_after = Pt(18)
    sr = sub.add_run("Phương án kỹ thuật cho tự động trích xuất minh chứng, xác định loại ấn phẩm và quy đổi giờ")
    sr.italic = True
    sr.font.size = Pt(11)
    sr.font.color.rgb = RGBColor(80, 80, 80)

    add_para(doc, "Báo cáo này đề xuất kiến trúc AI phù hợp với bài toán của hệ thống: người dùng hoặc quản lý cung cấp liên kết bài báo, PDF hoặc DOCX; hệ thống trích xuất metadata, xác định loại tài liệu, tra cứu ISSN trong dữ liệu xếp hạng theo năm và áp dụng luật quy đổi. Kết luận chính là sử dụng XLM-RoBERTa-base đã fine-tune làm mô hình Transformer trung tâm, kết hợp một LLM instruction-tuned làm bộ hỗ trợ cho trường hợp khó. Q1–Q4 và số giờ cuối cùng không do LLM tự suy đoán mà được xác định bằng dữ liệu SCImago và rule engine để bảo đảm khả năng kiểm tra.")

    add_heading(doc, "1. Phạm vi bài toán", 1)
    add_para(doc, "Hệ thống cần xử lý hai nhóm dữ liệu. Nhóm thứ nhất là minh chứng giảng dạy, trong đó quản lý có thể upload một file phân công giảng dạy để hệ thống đọc số tiết lý thuyết, thực hành, tự học hoặc hướng dẫn luận án và phân bổ cho từng giảng viên. Nhóm thứ hai là minh chứng nghiên cứu khoa học, trong đó người dùng thường nhập link hoặc DOI của bài báo. Với nhóm này, hệ thống cần lấy tiêu đề, tác giả, DOI, ISSN, tên tạp chí và năm xuất bản; sau đó tra cứu xếp hạng của tạp chí để áp dụng đúng mức quy đổi.")
    add_para(doc, "Mục tiêu của AI không phải là thay thế toàn bộ quy trình nghiệp vụ. AI làm nhiệm vụ đọc và chuẩn hóa thông tin đầu vào. Các quyết định có tính quy định, như Q1–Q4, mã luật, số giờ và điều kiện duyệt, phải được kiểm soát bởi cơ sở dữ liệu và rule engine.")

    add_heading(doc, "2. Phân biệt Transformer LLM và thư viện", 1)
    add_para(doc, "Transformer là kiến trúc mạng nơ-ron sử dụng cơ chế self-attention để xem xét mối quan hệ giữa các từ trong toàn bộ câu hoặc đoạn văn. Nhờ đó, mô hình có thể hiểu một từ dựa trên ngữ cảnh xung quanh. Đây là kiến trúc nền tảng, không phải tên của một thư viện cụ thể.")
    add_para(doc, "LLM là mô hình ngôn ngữ lớn, thường được huấn luyện để dự đoán và sinh chuỗi văn bản. Một LLM instruction-tuned có thể nhận yêu cầu bằng ngôn ngữ tự nhiên và trả về câu trả lời hoặc JSON. XLM-RoBERTa là mô hình Transformer encoder đa ngôn ngữ, phù hợp để hiểu và gắn nhãn văn bản nhưng không phải LLM sinh văn bản theo kiểu ChatGPT.")
    add_para(doc, "Hugging Face Transformers là thư viện lập trình dùng để tải tokenizer, mô hình và các lớp huấn luyện. Vì vậy, trong báo cáo cần ghi rõ tên mô hình, kiến trúc, tác vụ và cách fine-tune; không nên chỉ ghi “dùng thư viện Transformers”.")

    add_heading(doc, "3. Phương án mô hình được khuyến nghị", 1)
    add_model_table(doc)
    add_para(doc, "Nếu chỉ được chọn một mô hình để làm mô hình AI chính, nên chọn FacebookAI/xlm-roberta-base và fine-tune trên dữ liệu của dự án. Mô hình này phù hợp vì bài báo và metadata có thể sử dụng cả tiếng Việt lẫn tiếng Anh. PhoBERT nên được dùng làm mô hình đối chứng trên mẫu tiếng Việt. Qwen2.5-7B-Instruct là LLM bổ trợ, chỉ được gọi khi mô hình chính hoặc bộ trích xuất thông thường chưa đủ chắc chắn.")

    add_heading(doc, "4. Mô hình Transformer chính XLM RoBERTa", 1)
    add_heading(doc, "4.1. Đặc điểm kỹ thuật", 2)
    add_para(doc, "XLM-RoBERTa-base là mô hình Transformer encoder đa ngôn ngữ, được tiền huấn luyện bằng mục tiêu masked language modeling. Trong quá trình tiền huấn luyện, một phần token bị che và mô hình học cách dự đoán token bị che dựa trên ngữ cảnh. Mô hình được huấn luyện trên dữ liệu đa ngôn ngữ và có thể tạo ra biểu diễn ngữ nghĩa cho văn bản tiếng Việt, tiếng Anh và metadata quốc tế.")
    add_para(doc, "Sau khi tiền huấn luyện, mô hình chưa biết các nhãn riêng của dự án. Nhóm cần gắn thêm đầu ra phù hợp rồi fine-tune bằng dữ liệu đã gán nhãn. Đây là cách sử dụng mô hình có sẵn một cách khoa học, thay vì tuyên bố tự xây dựng một Transformer từ số 0.")

    add_heading(doc, "4.2. Tác vụ phân loại tài liệu", 2)
    add_para(doc, "Tác vụ phân loại nhận toàn bộ văn bản hoặc một đoạn metadata làm đầu vào và trả về một trong các nhãn đã định nghĩa. Đầu ra có thể gồm JOURNAL_ARTICLE, CONFERENCE_PAPER, BOOK, TEXTBOOK, THESIS, RESEARCH_REPORT và OTHER. Nếu cần bám sát Bảng 1, nhãn có thể được ánh xạ tiếp sang các mục 1.1 đến 2.3.")
    add_code_block(doc, "Văn bản → XLM-RoBERTa → lớp phân loại → loại tài liệu + xác suất dự đoán")
    add_para(doc, "Trong mã nguồn, đầu phân loại tương ứng với AutoModelForSequenceClassification. Mô hình trả về xác suất của từng lớp. Khi xác suất thấp hoặc hai lớp có xác suất gần nhau, hệ thống không nên tự tạo kết quả cuối mà chuyển sang LLM fallback hoặc yêu cầu quản lý kiểm tra.")

    add_heading(doc, "4.3. Tác vụ nhận dạng thực thể NER", 2)
    add_para(doc, "Tác vụ NER gắn nhãn cho từng token để xác định đoạn nào là tiêu đề, tác giả, DOI, ISSN, tên tạp chí hoặc năm xuất bản. Đầu ra có thể sử dụng hệ thống nhãn BIO, trong đó B là token bắt đầu thực thể, I là token tiếp theo của thực thể và O là token không thuộc thực thể.")
    add_code_block(doc, "Title: Indigenous water governance... → B-TITLE, I-TITLE, ...\nDOI: 10.1186/...                    → B-DOI\nISSN: 1746-4269                       → B-ISSN")
    add_para(doc, "Trong mã nguồn, đầu NER tương ứng với AutoModelForTokenClassification. Sau khi mô hình trả nhãn, bộ hậu xử lý ghép các token liên tiếp thành một trường hoàn chỉnh, loại bỏ ký tự thừa và kiểm tra định dạng DOI, ISSN, năm xuất bản.")

    add_heading(doc, "5. LLM bổ trợ Qwen2.5 7B Instruct", 1)
    add_para(doc, "Qwen2.5-7B-Instruct là mô hình ngôn ngữ sinh đã được instruction-tuned. Mô hình phù hợp để nhận một yêu cầu rõ ràng và trả về JSON có cấu trúc. Model card của Qwen mô tả khả năng hỗ trợ hơn 29 ngôn ngữ, trong đó có tiếng Việt, cùng khả năng xử lý ngữ cảnh dài và tạo đầu ra JSON.")
    add_para(doc, "Trong hệ thống, Qwen không được dùng để tự quyết định Q hoặc số giờ. LLM chỉ làm bộ hỗ trợ khi tài liệu có bố cục phức tạp, thông tin bị xuống dòng, metadata bị thiếu hoặc XLM-R có độ tin cậy thấp. Kết quả do LLM trả về phải được kiểm tra bằng DOI, ISSN, tên tài khoản và cơ sở dữ liệu trước khi lưu.")
    add_code_block(doc, "Đầu vào: văn bản bài báo hoặc đoạn metadata\nYêu cầu: chỉ trích xuất các trường xuất hiện trong văn bản\nĐầu ra: JSON gồm title, authors, doi, issn, journal, year, evidence")
    add_para(doc, "Nếu triển khai cục bộ, Qwen có thể được chạy qua Transformers, vLLM, Ollama hoặc máy chủ API tương thích OpenAI. Khi dùng API bên ngoài, cần ghi chính xác model ID, nhiệt độ, prompt, schema JSON và cơ chế xử lý lỗi trong báo cáo. API là cách gọi mô hình, không phải bản thân mô hình.")

    add_heading(doc, "6. Luồng xử lý hoàn chỉnh", 1)
    add_pipeline_table(doc)
    add_para(doc, "Luồng này giúp tách rõ phần AI khỏi phần nghiệp vụ. AI chịu trách nhiệm hiểu dữ liệu tự do; cơ sở dữ liệu chịu trách nhiệm xác định xếp hạng; rule engine chịu trách nhiệm tính toán. Khi cần giải thích kết quả, hệ thống có thể hiển thị nguồn metadata, ISSN đã đối chiếu, bản ghi SCImago, mã rule và số giờ sau quy đổi.")

    add_heading(doc, "7. Xác định Q1 Q2 Q3 Q4 bằng ISSN", 1)
    add_para(doc, "Q1–Q4 không nên được phân loại chỉ dựa trên nội dung tiêu đề hoặc câu trả lời tự sinh của LLM. Cùng một tạp chí có thể có xếp hạng khác nhau theo năm, ngành hoặc cơ sở dữ liệu. Vì vậy, hệ thống cần lấy ISSN hoặc eISSN từ link, DOI và metadata; sau đó tra ISSN trong file SCImago của đúng năm.")
    add_code_block(doc, "Link/DOI → ISSN → SCImago snapshot của năm → Q1/Q2/Q3/Q4 → mã rule → số giờ")
    add_para(doc, "Nếu không tìm thấy ISSN hoặc dữ liệu xếp hạng không có bản ghi tương ứng, hệ thống phải hiển thị trạng thái cần kiểm tra thay vì tự đoán Q. Quản trị viên có thể upload CSV mới khi dữ liệu xếp hạng được cập nhật, còn hệ thống lưu lại năm và nguồn của snapshot để phục vụ kiểm toán.")

    add_heading(doc, "8. Quy trình fine tune", 1)
    add_heading(doc, "8.1. Chuẩn bị dữ liệu", 2)
    add_para(doc, "Dữ liệu huấn luyện lấy từ các file PDF, DOCX, link bài báo và metadata đã kiểm tra trong thư mục dữ liệu của dự án. Cần làm sạch văn bản, bỏ phần lặp, chuẩn hóa khoảng trắng, giữ nguyên DOI và ISSN, đồng thời loại bỏ dữ liệu cá nhân không cần thiết.")
    add_heading(doc, "8.2. Gán nhãn phân loại", 2)
    add_code_block(doc, "document_text, label\nNghiên cứu về văn hóa..., JOURNAL_ARTICLE\nGiáo trình lịch sử..., TEXTBOOK\nBáo cáo tổng kết đề tài..., RESEARCH_REPORT")
    add_heading(doc, "8.3. Gán nhãn NER", 2)
    add_code_block(doc, "Indigenous       B-TITLE\nwater            I-TITLE\nLy               B-AUTHOR\nViet             I-AUTHOR\n10.1186/...      B-DOI")
    add_heading(doc, "8.4. Huấn luyện và kiểm soát", 2)
    add_para(doc, "Có thể bắt đầu với AdamW, learning rate khoảng 2e-5, batch size 8 hoặc 16, tối đa 3 đến 5 epoch và early stopping. Đây là cấu hình thử nghiệm ban đầu; cấu hình cuối cùng phải được chọn theo kết quả trên validation. Khi dữ liệu mất cân bằng, dùng class weight hoặc lấy mẫu cân bằng để các lớp ít dữ liệu không bị bỏ qua.")
    add_para(doc, "Dữ liệu nên được chia thành 70% train, 15% validation và 15% test. Các phiên bản khác nhau của cùng một bài báo không được đồng thời xuất hiện ở train và test, vì điều đó làm kết quả đánh giá cao giả tạo.")

    add_heading(doc, "9. Đánh giá tính khoa học của mô hình", 1)
    add_para(doc, "Không nên chỉ báo cáo một con số phần trăm chung. Cần so sánh nhiều phương án để chứng minh việc fine-tune có tác dụng:")
    add_number(doc, "Heuristic hoặc luật từ khóa làm đường cơ sở.")
    add_number(doc, "XLM-R chưa fine-tune để đo khả năng nền.")
    add_number(doc, "XLM-R đã fine-tune trên dữ liệu của dự án.")
    add_number(doc, "LLM instruction-tuned dùng độc lập.")
    add_number(doc, "Kiến trúc kết hợp XLM-R và LLM fallback.")
    add_para(doc, "Các chỉ số cần báo cáo gồm Accuracy, Precision, Recall, Macro-F1 và ma trận nhầm lẫn cho phân loại. Với NER, sử dụng entity-level Precision, Recall và F1 cho các thực thể TITLE, AUTHOR, DOI, ISSN, JOURNAL và YEAR. Ngoài ra, nên đo exact match của metadata, độ chính xác tra Q và độ chính xác end-to-end của số giờ cuối cùng.")
    add_para(doc, "Ngưỡng chuyển sang kiểm tra thủ công phải được chọn trên tập validation. Ví dụ, có thể bắt đầu thử ngưỡng 0.80 nhưng không được coi đó là kết quả chính thức trước khi đánh giá. Các trường không đạt ngưỡng hoặc có mâu thuẫn giữa nguồn nên được gắn trạng thái cần kiểm tra.")

    add_heading(doc, "10. Vì sao phương án này phù hợp với dự án", 1)
    add_bullet(doc, "Có mô hình cụ thể, có tên phiên bản và có kiến trúc rõ ràng, đáp ứng yêu cầu về tính kỹ thuật của đề tài.")
    add_bullet(doc, "XLM-R xử lý được tài liệu song ngữ, phù hợp với bài báo quốc tế và metadata tiếng Việt.")
    add_bullet(doc, "Fine-tune trên dữ liệu nội bộ giúp mô hình học đúng các loại minh chứng và cách trình bày thường gặp trong dự án.")
    add_bullet(doc, "LLM được giới hạn ở vai trò bổ trợ, giảm nguy cơ bịa DOI, ISSN, Q hoặc số giờ.")
    add_bullet(doc, "Q1–Q4 và giờ quy đổi có nguồn dữ liệu và rule rõ ràng, dễ giải thích khi giáo viên hỏi.")
    add_bullet(doc, "Có thể đo lường bằng các chỉ số chuẩn thay vì chỉ trình diễn một vài ví dụ.")

    add_heading(doc, "11. Giới hạn và hướng phát triển", 1)
    add_para(doc, "Kết quả phụ thuộc vào chất lượng dữ liệu gán nhãn và mức đa dạng của các file. Nếu chỉ có ít mẫu, mô hình có thể học thuộc cách trình bày thay vì học bản chất. PDF scan cần thêm OCR; bảng phân công giảng dạy cần bộ đọc bảng và quy tắc ánh xạ cột. Các trường hợp thiếu ISSN hoặc tạp chí chưa có trong snapshot vẫn cần người quản lý xác nhận.")
    add_para(doc, "Giai đoạn tiếp theo có thể bổ sung học từ phản hồi của quản lý, tự cập nhật snapshot SCImago theo năm, phát hiện bản ghi trùng, phát hiện xung đột tên tác giả và hiển thị lý do mô hình chọn nhãn. Những phần này nên được triển khai sau khi bộ phân loại, NER và rule engine đã có bộ test ổn định.")

    add_heading(doc, "12. Câu trả lời ngắn khi giáo viên hỏi", 1)
    add_para(doc, "Hệ thống sử dụng mô hình XLM-RoBERTa-base, là một Transformer encoder đa ngôn ngữ được fine-tune cho hai tác vụ: phân loại loại tài liệu và nhận dạng thực thể để lấy tiêu đề, tác giả, DOI, ISSN, tên tạp chí và năm xuất bản. Một LLM instruction-tuned được sử dụng làm bộ hỗ trợ khi tài liệu khó trích xuất hoặc mô hình chính có độ tin cậy thấp. Tuy nhiên, hệ thống không để LLM tự quyết định Q hoặc số giờ. Q được tra cứu theo ISSN trong dữ liệu SCImago theo năm, sau đó rule engine áp dụng luật quy đổi để tạo kết quả có thể kiểm tra và giải thích.")

    add_heading(doc, "13. Tài liệu tham khảo", 1)
    refs = [
        ("Conneau và cộng sự", "Unsupervised Cross-lingual Representation Learning at Scale", "https://arxiv.org/abs/1911.02116"),
        ("Hugging Face", "FacebookAI/xlm-roberta-base Model Card", "https://huggingface.co/FacebookAI/xlm-roberta-base"),
        ("Nguyen và Nguyen", "PhoBERT: Pre-trained language models for Vietnamese", "https://aclanthology.org/2020.findings-emnlp.92/"),
        ("Qwen Team", "Qwen2.5-7B-Instruct Model Card", "https://huggingface.co/Qwen/Qwen2.5-7B-Instruct"),
    ]
    for i, (author, title_text, url) in enumerate(refs, 1):
        p = doc.add_paragraph()
        p.paragraph_format.left_indent = Inches(0.15)
        p.paragraph_format.first_line_indent = Inches(-0.15)
        p.paragraph_format.space_after = Pt(4)
        p.add_run(f"[{i}] {author}. {title_text}. ")
        add_hyperlink(p, url, url)

    doc.core_properties.title = "Đề xuất mô hình LLM và Transformer cho hệ thống quản lý giờ làm việc tiêu chuẩn"
    doc.core_properties.subject = "Mô hình AI, fine-tune XLM-RoBERTa, LLM và quy trình xác định Q"
    doc.core_properties.author = ""
    doc.save(OUT)
    print(OUT)


if __name__ == "__main__":
    main()
