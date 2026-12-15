from pathlib import Path
import re

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


ROOT = Path(r"D:\DOANTOTNGHIEP")
SOURCE = ROOT / "Bao_cao_AI_phan_loai_bai_bao_khoa_hoc.docx"
OUTPUT = ROOT / "Bao_cao_AI_phan_loai_bai_bao_khoa_hoc_Chuong5_simplified.docx"


def set_cell_shading(cell, fill: str) -> None:
    # Bảng báo cáo dùng định dạng Word thuần túy: nền trắng, không tô màu.
    return


def set_repeat_table_header(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    header = OxmlElement("w:tblHeader")
    header.set(qn("w:val"), "true")
    tr_pr.append(header)


def keep_with_next(paragraph) -> None:
    paragraph.paragraph_format.keep_with_next = True


def add_caption(doc, text: str):
    paragraph = doc.add_paragraph()
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    paragraph.paragraph_format.space_before = Pt(4)
    paragraph.paragraph_format.space_after = Pt(4)
    keep_with_next(paragraph)
    run = paragraph.add_run(text)
    run.bold = True
    run.italic = True
    run.font.name = "Times New Roman"
    run.font.size = Pt(10.5)
    return paragraph


def add_paragraph(doc, text: str = "", style: str = "Normal", bold: bool = False):
    paragraph = doc.add_paragraph(style=style)
    if text:
        run = paragraph.add_run(text)
        run.bold = bold
        run.font.name = "Times New Roman"
    return paragraph


def add_heading(doc, text: str, level: int):
    paragraph = doc.add_paragraph(text, style=f"Heading {level}")
    if level == 1 and getattr(doc, "_pending_page_break", False):
        paragraph.paragraph_format.page_break_before = True
        doc._pending_page_break = False
    keep_with_next(paragraph)
    return paragraph


def add_bullet(doc, text: str):
    paragraph = doc.add_paragraph(text, style="List Bullet")
    paragraph.paragraph_format.space_after = Pt(3)
    return paragraph


def add_number(doc, text: str):
    paragraph = doc.add_paragraph(text, style="List Number")
    paragraph.paragraph_format.space_after = Pt(3)
    return paragraph


def add_table(doc, headers, rows, widths=None, font_size=10.0):
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    header_row = table.rows[0]
    set_repeat_table_header(header_row)
    for index, value in enumerate(headers):
        cell = header_row.cells[index]
        cell.text = str(value)
        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
        set_cell_shading(cell, "5B9BD5")
        for paragraph in cell.paragraphs:
            paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
            for run in paragraph.runs:
                run.bold = True
                run.font.name = "Times New Roman"
                run.font.size = Pt(font_size)
    for row_values in rows:
        cells = table.add_row().cells
        for index, value in enumerate(row_values):
            cell = cells[index]
            cell.text = str(value)
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            for paragraph in cell.paragraphs:
                paragraph.paragraph_format.space_after = Pt(0)
                if index > 0 and all(ch in "0123456789%.,/- " for ch in str(value)):
                    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
                for run in paragraph.runs:
                    run.font.name = "Times New Roman"
                    run.font.size = Pt(font_size)
        if len(table.rows) % 2 == 0:
            for cell in cells:
                set_cell_shading(cell, "EAF2F8")
    if widths:
        for row in table.rows:
            for index, width in enumerate(widths):
                row.cells[index].width = Inches(width)
    doc.add_paragraph().paragraph_format.space_after = Pt(0)
    return table


def add_code_block(doc, text: str):
    paragraph = doc.add_paragraph()
    paragraph.paragraph_format.left_indent = Inches(0.35)
    paragraph.paragraph_format.right_indent = Inches(0.2)
    paragraph.paragraph_format.space_before = Pt(2)
    paragraph.paragraph_format.space_after = Pt(5)
    run = paragraph.add_run(text)
    run.font.name = "Consolas"
    run.font.size = Pt(9.5)
    return paragraph


def clear_body(doc):
    body = doc._element.body
    for child in list(body):
        if child.tag != qn("w:sectPr"):
            body.remove(child)


def add_page_break(doc):
    doc._pending_page_break = True


def keep_only_chapter5(doc):
    body = doc._element.body
    blocks = list(body)
    start = None
    end = None
    for index, block in enumerate(blocks):
        if block.tag != qn("w:p"):
            continue
        text = "".join(node.text or "" for node in block.iter(qn("w:t")))
        if text.strip().startswith("CHƯƠNG 5.") and start is None:
            start = index
        elif start is not None and text.strip().startswith("CHƯƠNG 6."):
            end = index
            break
    if start is None:
        raise RuntimeError("Không tìm thấy tiêu đề Chương 5 để rút gọn báo cáo")
    if end is None:
        end = len(blocks)
    for block in blocks[:start] + blocks[end:]:
        if block.tag != qn("w:sectPr"):
            body.remove(block)


def merge_into_single_chapter(doc):
    """Gộp toàn bộ nội dung báo cáo vào một chương 5 duy nhất."""
    chapter_seen = False
    section_no = 0
    subsection_no = 0
    table_no = 0

    for paragraph in list(doc.paragraphs):
        text = paragraph.text.strip()
        style_name = paragraph.style.name if paragraph.style else ""

        if style_name == "Heading 1":
            if text.startswith("CHƯƠNG 1.") and not chapter_seen:
                paragraph.text = "CHƯƠNG 5. TỔNG QUAN, PHÂN TÍCH VÀ THỰC NGHIỆM CÁC MÔ HÌNH AI"
                chapter_seen = True
            elif text.startswith("TÀI LIỆU THAM KHẢO"):
                section_no += 1
                paragraph.style = "Heading 2"
                paragraph.text = f"5.{section_no}. Tài liệu tham khảo"
                subsection_no = 0
            else:
                parent = paragraph._element.getparent()
                parent.remove(paragraph._element)
            continue

        if style_name == "Heading 2":
            section_no += 1
            subsection_no = 0
            title = re.sub(r"^\d+(?:\.\d+)+\.\s*", "", text)
            paragraph.text = f"5.{section_no}. {title}"
            continue

        if style_name == "Heading 3":
            subsection_no += 1
            title = re.sub(r"^\d+(?:\.\d+)+\.\s*", "", text)
            paragraph.text = f"5.{section_no}.{subsection_no}. {title}"
            continue

        if text.startswith("Bảng "):
            table_no += 1
            caption = re.sub(r"^Bảng\s+\d+(?:\.\d+)*\.\s*", "", text)
            paragraph.text = f"Bảng 5.{table_no}. {caption}"

    if not chapter_seen:
        raise RuntimeError("Không tìm thấy Chương 1 để chuyển thành Chương 5")


def insert_explanation_after(paragraph, text: str):
    new_paragraph = paragraph._parent.add_paragraph(style="Normal")
    new_paragraph.paragraph_format.space_after = Pt(6)
    new_paragraph.paragraph_format.line_spacing = 1.15
    new_paragraph.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    run = new_paragraph.add_run(text)
    run.font.name = "Times New Roman"
    run.font.size = Pt(12)
    paragraph._p.addnext(new_paragraph._p)
    return new_paragraph


def enrich_like_reference_report(doc):
    """Bổ sung phần dẫn giải và đưa kiểu chữ về gần cách trình bày của báo cáo mẫu."""
    for style_name, size in [("Title", 16), ("Heading 1", 16), ("Heading 2", 13), ("Heading 3", 12), ("Heading 4", 11)]:
        style = doc.styles[style_name]
        style.font.name = "Times New Roman"
        style.font.size = Pt(size)
        style.font.bold = True
        style.font.color.rgb = RGBColor(0, 0, 0)

    for paragraph in doc.paragraphs:
        if paragraph.style.name in {"Normal", "List Bullet", "List Number"}:
            paragraph.paragraph_format.line_spacing = 1.15
            paragraph.paragraph_format.space_after = Pt(6)
            paragraph.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        if any((run.font.name or "") == "Consolas" for run in paragraph.runs):
            paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
            paragraph.paragraph_format.line_spacing = 1.0
            paragraph.paragraph_format.space_after = Pt(4)

    explanations = {
        "5.1. Bối cảnh và mục tiêu": (
            "Vấn đề đặt ra không chỉ là đọc được nội dung của một bài báo, mà còn phải biến nội dung đó thành dữ liệu có thể kiểm tra và sử dụng trong quy trình nghiệp vụ. "
            "Nếu người dùng tự nhập từng trường thông tin, hệ thống dễ phát sinh sai DOI, sai ISSN, nhầm tác giả hoặc chọn nhầm loại hoạt động. Vì vậy, phần AI được thiết kế như một chuỗi xử lý liên tiếp, trong đó mỗi bước tạo ra dữ liệu đầu vào có cấu trúc cho bước tiếp theo."
        ),
        "5.2. Phạm vi xử lý": (
            "Phạm vi được giới hạn ở những thông tin cần thiết cho việc phân loại và quy đổi: ngôn ngữ, loại tài liệu, metadata của công bố và dữ liệu phục vụ đối chiếu nguồn. Hệ thống không coi mọi văn bản tải lên là minh chứng hợp lệ; những trường hợp không đủ căn cứ hoặc có độ tin cậy thấp phải được chuyển sang bước kiểm tra của quản lý."
        ),
        "5.3. Đầu ra của dịch vụ AI": (
            "Bảng dưới đây mô tả mối liên hệ giữa tác vụ AI và dữ liệu mà hệ thống nghiệp vụ nhận được. Các trường đầu ra không được dùng độc lập: metadata được kiểm tra với nguồn công bố, còn số giờ cuối cùng được tính bởi Rule Engine theo luật đã quản trị."
        ),
        "5.4. Xử lý tài liệu đa định dạng": (
            "Việc đọc tài liệu được thực hiện theo nguyên tắc ưu tiên phương pháp đơn giản và có thể kiểm tra trước. Hệ thống thử đọc lớp văn bản của PDF hoặc nội dung DOCX; chỉ khi kết quả quá ngắn, rỗng hoặc không có ý nghĩa mới chuyển sang OCR. Cách này giúp giảm thời gian xử lý và hạn chế việc OCR làm sai ký tự trong DOI, ISSN hoặc tên riêng."
        ),
        "5.5. Kiến trúc Transformer": (
            "Trong Transformer, self-attention cho phép mỗi token xem xét các token khác trong cùng ngữ cảnh, nhờ đó mô hình có thể liên hệ một tên tác giả với tiêu đề, tạp chí hoặc năm xuất bản ở vị trí khác trong văn bản. Khi áp dụng vào dự án, encoder đã huấn luyện trước được giữ lại và chỉ bổ sung đầu ra phù hợp với nhiệm vụ phân loại hoặc nhận diện thực thể."
        ),
        "5.6. PhoBERT và XLM-R": (
            "Hai mô hình không được sử dụng theo cách thay thế tùy ý. XLM-R đảm nhiệm nhận diện ngôn ngữ và xử lý các văn bản không phải tiếng Việt; nếu đầu vào là tiếng Việt, bộ định tuyến chọn PhoBERT vì mô hình này được huấn luyện trước trên ngữ liệu tiếng Việt. Thiết kế định tuyến này vừa phù hợp với đặc điểm ngôn ngữ, vừa cho phép báo cáo riêng chất lượng của từng mô hình."
        ),
        "5.7. Nhận diện thực thể theo BIO": (
            "NER giải quyết câu hỏi tài liệu chứa thông tin ở đâu, khác với phân loại tài liệu là câu hỏi tài liệu thuộc loại nào. Nhãn B- đánh dấu vị trí bắt đầu, nhãn I- đánh dấu phần tiếp theo và nhãn O biểu thị token không thuộc trường cần lấy. Sau khi ghép các token liên tiếp, hệ thống thu được các trường metadata hoàn chỉnh để kiểm tra và lưu trữ."
        ),
        "5.8. OCR và mô hình ngôn ngữ lớn dự phòng": (
            "LLM/API được đặt ở nhánh dự phòng nhằm xử lý tài liệu scan hoặc trường hợp parser và mô hình fine-tune chưa đủ căn cứ. Đây không phải thành phần quyết định loại Q hay số giờ. Kết quả từ nhánh dự phòng luôn được gắn cờ, kiểm tra định dạng và đối chiếu lại với metadata nguồn trước khi đưa vào hồ sơ."
        ),
        "5.9. Tra cứu nguồn công bố và luật nghiệp vụ": (
            "AI chỉ nhận diện và chuẩn hóa dữ liệu đầu vào; việc xác định nguồn công bố, quartile và số giờ phải dựa trên dữ liệu tham chiếu cùng luật đã được quản trị viên cấu hình. Việc tách riêng hai lớp này giúp hệ thống giải thích được vì sao một bản kê khai nhận một mức giờ cụ thể và tránh để mô hình ngôn ngữ tự suy đoán quy định."
        ),
        "5.10. Nguồn dữ liệu": (
            "Bộ dữ liệu được xây dựng từ nhiều nguồn vì không có một kho công khai duy nhất phản ánh đúng các loại minh chứng của dự án. OpenAlex và metadata DOI cung cấp mẫu học thuật; tài liệu nội bộ cung cấp các trường hợp phân công, minh chứng và cách trình bày thực tế; dữ liệu SCImago dùng cho bước tham chiếu tạp chí. Các nguồn được tách rõ để có thể đánh giá nguồn nào tạo ra nhãn và nguồn nào chỉ dùng để xác minh."
        ),
        "5.11. Bộ nhãn phân loại tài liệu": (
            "Bảy nhãn được xây dựng theo loại tài liệu mà hệ thống cần xử lý, không phải theo tên file. JOURNAL_ARTICLE và CONFERENCE_PAPER phân biệt công bố tạp chí với công bố hội thảo; THESIS, TEXTBOOK và RESEARCH_REPORT phản ánh các dạng học thuật khác; TEACHING_ASSIGNMENT dành cho bảng phân công giảng dạy; OTHER là lớp an toàn khi tài liệu chưa đủ căn cứ."
        ),
        "5.13. Làm sạch và chuẩn hóa dữ liệu": (
            "Làm sạch dữ liệu có vai trò quyết định vì mô hình có thể học nhầm từ một chuỗi DOI sai định dạng, bản ghi trùng hoặc nhãn không nhất quán. Sau khi chuẩn hóa Unicode và khoảng trắng, dữ liệu được kiểm tra theo DOI, ISSN, năm và khóa định danh nguồn; các bản ghi nghi trùng được loại trước khi chia tập để tránh cùng một tài liệu xuất hiện ở cả train và test."
        ),
        "5.14. Quy trình gán nhãn": (
            "Gán nhãn được thực hiện theo hai lớp. Lớp thứ nhất dùng metadata và nguồn tài liệu để tạo nhãn ban đầu; lớp thứ hai do con người rà soát các mẫu khó, đặc biệt là tài liệu có tiêu đề ngắn, thiếu DOI hoặc có thể đồng thời giống báo cáo và bài báo. Với NER, vị trí trường được căn chỉnh với token rồi kiểm tra lại các trường hợp xuống dòng, dấu câu và DOI bị tách."
        ),
        "5.15. Kiến trúc pipeline AI": (
            "Pipeline được tổ chức theo dạng tuần tự để mỗi bước có thể kiểm thử độc lập. Nếu một bước không tạo được dữ liệu hợp lệ, hệ thống không âm thầm chuyển sang tính giờ mà trả về trạng thái cần kiểm tra. Nhờ đó, người quản lý có thể xác định lỗi nằm ở khâu đọc tài liệu, mô hình, tra cứu nguồn hay luật quy đổi."
        ),
        "5.16. Mô hình phân loại": (
            "Ở bài toán phân loại, toàn bộ chuỗi văn bản sau tokenizer được đưa qua encoder; biểu diễn của chuỗi được chuyển vào classification head để dự đoán xác suất của từng nhãn. Trong giai đoạn fine-tune, sai số dự đoán được lan truyền ngược để điều chỉnh encoder và head theo dữ liệu dự án. Checkpoint được chọn trên validation bằng Macro-F1 để không chỉ ưu tiên các lớp có nhiều mẫu."
        ),
        "5.17. Mô hình NER": (
            "NER sử dụng token-classification head nên đầu ra có một nhãn cho mỗi token. Khi một từ bị tách thành nhiều sub-token, nhãn được căn chỉnh theo word id để tránh làm sai số lượng thực thể. Sau dự đoán, các token liên tiếp cùng loại được ghép lại thành một trường metadata và đưa qua bước chuẩn hóa định dạng."
        ),
        "5.18. Cơ chế dự phòng và kiểm soát kết quả": (
            "Confidence chỉ là tín hiệu để chọn cách xử lý tiếp theo, không phải bằng chứng cuối cùng cho tính đúng đắn. Với confidence thấp, hệ thống dùng heuristic hoặc LLM/API để hỗ trợ đọc, sau đó vẫn giữ trạng thái cần kiểm tra nếu thiếu DOI, ISSN hoặc nguồn xác minh. Cơ chế này giúp giảm rủi ro tự động điền sai nhưng vẫn bảo đảm các trường hợp thông thường được xử lý tự động."
        ),
        "5.19. Tích hợp với hệ thống nghiệp vụ": (
            "Kết quả AI được trả về dưới dạng dữ liệu có cấu trúc gồm loại tài liệu, ngôn ngữ, trường metadata, confidence và trạng thái xử lý. Backend sử dụng dữ liệu này để tìm luật theo năm, tính giờ và lưu dấu vết. Người quản lý có thể chỉnh sửa kết quả trong trường hợp tài liệu đặc biệt; thay đổi đó cũng là căn cứ để bổ sung dữ liệu gán nhãn ở các lần huấn luyện sau."
        ),
        "5.20. Phát biểu bài toán và lý do lựa chọn phương pháp": (
            "Phần thực nghiệm được xây dựng để trả lời đồng thời hai yêu cầu: mô hình phải nhận diện được nội dung tài liệu và hệ thống phải đưa kết quả đó vào quy trình quy đổi có kiểm soát. Vì vậy, đánh giá không dừng ở Accuracy của một mô hình mà còn xem xét khả năng nối tiếp giữa đọc tài liệu, phân loại, trích xuất, tra cứu nguồn và tính giờ."
        ),
        "5.21. Quy trình xử lý và tạo kết quả": (
            "Quy trình thực nghiệm mô phỏng luồng người dùng thực tế: cung cấp URL, DOI hoặc tệp, nhận văn bản chuẩn hóa, xác định ngôn ngữ, chạy bộ phân loại phù hợp, trích xuất metadata và cuối cùng kiểm tra với nguồn công bố. Cách mô tả theo từng bước giúp phân biệt rõ lỗi của mô hình với lỗi do tài liệu không thể truy cập hoặc do thiếu dữ liệu tham chiếu."
        ),
        "5.22. Các cấu hình thực nghiệm": (
            "Các cấu hình được đặt cạnh nhau để đo tác động của từng thành phần, thay vì chỉ báo cáo một kết quả đơn lẻ. M1–M4 là các mô hình chính; M5 và M6 là cơ chế dự phòng. Việc tách vai trò này phản ánh đúng kiến trúc triển khai, trong đó mô hình fine-tune chịu trách nhiệm dự đoán còn heuristic và API chỉ hỗ trợ các trường hợp khó."
        ),
        "5.23. Xây dựng bộ dữ liệu và nhãn đánh giá": (
            "Bộ dữ liệu đánh giá được tách khỏi dữ liệu dùng để cập nhật mô hình. Mỗi mẫu cần có văn bản, nhãn, thông tin nguồn và khi có thể là DOI hoặc title để đối chiếu. Cách lưu này cho phép đánh giá không chỉ việc mô hình dự đoán đúng nhãn mà còn kiểm tra được hệ thống có trích xuất đúng metadata và chuyển đúng mã nghiệp vụ hay không."
        ),
        "5.24. Kết quả thực nghiệm": (
            "Kết quả được trình bày theo từng nhiệm vụ để tránh gộp các chỉ số không cùng ý nghĩa. Language ID đo khả năng chọn đúng nhánh ngôn ngữ; document type đo khả năng phân loại tài liệu; NER đo khả năng lấy đúng trường. Sau đó, bảng phân tích lỗi giải thích vì sao một kết quả có thể đúng về nhãn nhưng vẫn chưa đủ an toàn để tự động tính giờ."
        ),
        "5.25. Kết luận chương": (
            "Kết quả thực nghiệm cho thấy pipeline đã hình thành đầy đủ từ dữ liệu đầu vào đến kết quả phục vụ quy đổi. Tuy nhiên, mức độ tự động hóa phải gắn với độ tin cậy và khả năng xác minh: loại tài liệu hoặc trường metadata thiếu căn cứ không được phép làm thay đổi số giờ một cách âm thầm."
        ),
        "5.26. Kết quả đạt được": (
            "Những kết quả đạt được gồm cả phần mô hình và phần tích hợp hệ thống. Mô hình cung cấp dự đoán có cấu trúc; các nguồn metadata, danh mục ISSN/SCImago và Rule Engine biến dự đoán đó thành quy trình có thể kiểm tra, chỉnh sửa và giải thích bởi người quản lý."
        ),
        "5.27. Hạn chế": (
            "Các hạn chế hiện tại chủ yếu đến từ quy mô và độ đa dạng dữ liệu, không chỉ từ kiến trúc mô hình. Đặc biệt, NER và TEACHING_ASSIGNMENT còn ít mẫu nên các con số đánh giá cần được xem là kết quả ban đầu; khi triển khai thực tế, hệ thống vẫn phải duy trì cơ chế kiểm tra của con người."
        ),
        "5.28. Hướng phát triển": (
            "Hướng phát triển ưu tiên là bổ sung dữ liệu thật đã được quản lý xác nhận, mở rộng các bố cục PDF/DOCX và ghi nhận phản hồi khi người dùng sửa kết quả. Khi có đủ mẫu, có thể huấn luyện lại theo chu kỳ, so sánh trước và sau cập nhật bằng cùng một tập test cố định để bảo đảm việc cải thiện là đo được."
        ),
    }

    for title, text in explanations.items():
        paragraph = next((p for p in doc.paragraphs if p.text.strip() == title), None)
        if paragraph is not None:
            insert_explanation_after(paragraph, text)


def consolidate_major_sections(doc):
    """Giảm số mục lớn, nhưng vẫn giữ các nội dung chi tiết ở cấp mục con."""
    groups = [
        ("5.1. Bối cảnh, mục tiêu và phạm vi bài toán", ["5.1.", "5.2.", "5.3."]),
        ("5.2. Cơ sở mô hình và công nghệ AI", ["5.4.", "5.5.", "5.6.", "5.7.", "5.8.", "5.9."]),
        ("5.3. Dữ liệu, nhãn và xây dựng mô hình", ["5.10.", "5.11.", "5.12.", "5.13.", "5.14."]),
        ("5.4. Kiến trúc pipeline và tích hợp hệ thống", ["5.15.", "5.16.", "5.17.", "5.18.", "5.19."]),
        ("5.5. Thiết kế thực nghiệm và phương pháp đánh giá", ["5.20.", "5.21.", "5.22.", "5.23."]),
        ("5.6. Kết quả thực nghiệm", ["5.24."]),
        ("5.7. Kết luận thực nghiệm và kết quả đạt được", ["5.25.", "5.26."]),
        ("5.8. Hạn chế và hướng phát triển", ["5.27.", "5.28."]),
    ]

    for group_number, (main_title, prefixes) in enumerate(groups, start=1):
        paragraphs = list(doc.paragraphs)
        targets = [
            p for p in paragraphs
            if p.style.name == "Heading 2" and any(p.text.strip().startswith(prefix) for prefix in prefixes)
        ]
        if not targets:
            continue

        for subsection_number, target in enumerate(targets, start=1):
            old_title = re.sub(r"^\d+(?:\.\d+)+\.\s*", "", target.text.strip())
            if subsection_number == 1:
                target.style = "Heading 2"
                target.text = main_title
                parent_number = f"5.{group_number}"
            else:
                target.style = "Heading 3"
                target.text = f"5.{group_number}.{subsection_number - 1}. {old_title}"
                parent_number = f"5.{group_number}.{subsection_number - 1}"

            index = paragraphs.index(target)
            child_number = 0
            for child in paragraphs[index + 1:]:
                if child.style.name in {"Heading 1", "Heading 2"}:
                    break
                if child.style.name == "Heading 3":
                    child_number += 1
                    child_title = re.sub(r"^\d+(?:\.\d+)+\.\s*", "", child.text.strip())
                    child.style = "Heading 4"
                    child.text = f"{parent_number}.{child_number}. {child_title}"

    reference_heading = next((p for p in doc.paragraphs if p.text.strip().startswith("5.29.")), None)
    if reference_heading is not None:
        reference_heading.style = "Heading 2"
        reference_heading.text = "TÀI LIỆU THAM KHẢO"


def simplify_subsections(doc):
    """Giữ nội dung chi tiết nhưng bỏ quá nhiều cấp đánh số trong phần thân."""
    for paragraph in doc.paragraphs:
        if paragraph.style.name not in {"Heading 3", "Heading 4"}:
            continue
        title = re.sub(r"^5(?:\.\d+)+\.\s*", "", paragraph.text.strip())
        paragraph.style = "Normal"
        paragraph.text = title
        paragraph.paragraph_format.space_before = Pt(8)
        paragraph.paragraph_format.space_after = Pt(4)
        paragraph.paragraph_format.line_spacing = 1.0
        paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
        for run in paragraph.runs:
            run.bold = True
            run.font.name = "Times New Roman"
            run.font.size = Pt(12)


def build():
    doc = Document(SOURCE)
    clear_body(doc)
    section = doc.sections[0]
    section.top_margin = Inches(0.8)
    section.bottom_margin = Inches(0.75)
    section.left_margin = Inches(1.0)
    section.right_margin = Inches(0.8)

    # Preserve the existing report typography while making table text compact.
    doc.styles["Normal"].font.name = "Times New Roman"
    doc.styles["Normal"].font.size = Pt(12)

    title = doc.add_paragraph(style="Title")
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.add_run("BÁO CÁO NGHIÊN CỨU VÀ THỰC NGHIỆM CÁC MÔ HÌNH AI\nCHO PHÂN TÍCH MINH CHỨNG KHOA HỌC").bold = True
    subtitle = doc.add_paragraph()
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    subtitle.add_run("Hệ thống quản lý giờ làm việc tiêu chuẩn").italic = True
    doc.add_paragraph()

    add_heading(doc, "CHƯƠNG 1. TỔNG QUAN BÀI TOÁN AI", 1)
    add_heading(doc, "1.1. Bối cảnh và mục tiêu", 2)
    add_paragraph(doc, "Hệ thống cần tiếp nhận bài báo khoa học từ đường liên kết DOI, URL, tệp PDF hoặc tệp Word. Thay vì yêu cầu người dùng nhập thủ công tiêu đề, tác giả, DOI, ISSN, tên tạp chí và năm xuất bản, dịch vụ AI tự động đọc minh chứng, trích xuất thông tin và chuyển kết quả cho hệ thống quy đổi giờ làm việc.")
    add_paragraph(doc, "Bài toán gồm hai luồng chính. Luồng thứ nhất xử lý minh chứng nghiên cứu khoa học của giảng viên và nghiên cứu viên. Luồng thứ hai xử lý tệp phân công giảng dạy do quản lý tải lên, trích xuất từng dòng phân công, đối chiếu với tài khoản người dùng và tính giờ theo luật của năm học.")
    add_heading(doc, "1.2. Phạm vi xử lý", 2)
    add_bullet(doc, "Nhận diện ngôn ngữ tiếng Việt, tiếng Anh, tiếng Trung và tiếng Nga.")
    add_bullet(doc, "Phân loại loại tài liệu theo bảy nhãn của hệ thống.")
    add_bullet(doc, "Trích xuất tiêu đề, tác giả, DOI, ISSN, tên tạp chí và năm xuất bản.")
    add_bullet(doc, "Đọc PDF scan bằng OCR khi không có lớp văn bản.")
    add_bullet(doc, "Tra cứu nguồn công bố và quartile theo ISSN.")
    add_bullet(doc, "Ánh xạ kết quả vào luật quy đổi, không để LLM tự quyết định Q hoặc số giờ.")
    add_heading(doc, "1.3. Đầu ra của dịch vụ AI", 2)
    add_table(doc, ["Tác vụ", "Đầu vào", "Đầu ra"], [
        ["Nhận diện ngôn ngữ", "Tiêu đề, tóm tắt, nội dung", "Vietnamese, English, Russian, Chinese"],
        ["Phân loại tài liệu", "Văn bản đã chuẩn hóa", "Một trong bảy nhãn tài liệu"],
        ["Trích xuất NER", "Chuỗi token", "TITLE, AUTHOR, DOI, ISSN, JOURNAL, YEAR"],
        ["Xác minh công bố", "ISSN, DOI, tên tạp chí, năm", "Metadata và quartile"],
        ["Quy đổi", "Mã nghiệp vụ và luật", "Số giờ, trạng thái và độ tin cậy"],
    ], widths=[1.55, 2.25, 2.55])
    add_caption(doc, "Bảng 1.1. Các tác vụ AI và đầu ra của hệ thống")

    add_page_break(doc)
    add_heading(doc, "CHƯƠNG 2. CƠ SỞ LÝ THUYẾT VÀ CÔNG NGHỆ AI", 1)
    add_heading(doc, "2.1. Xử lý tài liệu đa định dạng", 2)
    add_paragraph(doc, "Tài liệu PDF có thể chứa lớp văn bản hoặc chỉ chứa ảnh. Tài liệu Word DOCX thường chứa văn bản, bảng và thông tin định dạng. Hệ thống đọc văn bản trước; nếu lượng văn bản trích xuất quá ít, tài liệu được chuyển sang nhánh OCR. Kết quả cuối cùng được chuẩn hóa thành một chuỗi văn bản dùng chung cho các mô hình phía sau.")
    add_heading(doc, "2.2. Kiến trúc Transformer", 2)
    add_paragraph(doc, "Transformer là kiến trúc mạng học sâu sử dụng cơ chế self-attention để xác định mối liên hệ giữa các token trong văn bản. Mô hình nền được huấn luyện trước trên lượng lớn văn bản, sau đó được gắn thêm đầu ra phù hợp với từng nhiệm vụ và fine-tune bằng dữ liệu của dự án.")
    add_paragraph(doc, "Với phân loại tài liệu, biểu diễn của toàn bộ chuỗi được đưa vào classification head. Với NER, biểu diễn của từng token được đưa vào token-classification head để dự đoán nhãn BIO.")
    add_heading(doc, "2.3. PhoBERT và XLM-R", 2)
    add_paragraph(doc, "PhoBERT là mô hình Transformer được huấn luyện trước cho tiếng Việt, phù hợp với văn bản tiếng Việt có dấu và các cách ghép từ đặc trưng. XLM-R là mô hình Transformer đa ngôn ngữ, được dùng cho nhận diện ngôn ngữ và các tài liệu tiếng Anh, tiếng Trung, tiếng Nga.")
    add_heading(doc, "2.4. Nhận diện thực thể theo BIO", 2)
    add_paragraph(doc, "Mỗi token được gán một nhãn bắt đầu bằng B- nếu là token đầu tiên của thực thể, I- nếu tiếp tục thực thể và O nếu không thuộc thực thể. Cách gán nhãn này cho phép hệ thống xác định ranh giới của tiêu đề, tác giả, DOI, ISSN, tạp chí và năm.")
    add_heading(doc, "2.5. OCR và mô hình ngôn ngữ lớn dự phòng", 2)
    add_paragraph(doc, "LLM/API không phải mô hình phân loại chính. API chỉ được sử dụng trong các trường hợp mô hình fine-tune chưa có checkpoint, tài liệu scan cần OCR hoặc metadata không thể đọc bằng parser thông thường. Kết quả API phải được kiểm tra lại bằng biểu thức định dạng DOI, ISSN, dữ liệu nguồn công bố và Rule Engine.")
    add_heading(doc, "2.6. Tra cứu nguồn công bố và luật nghiệp vụ", 2)
    add_paragraph(doc, "Sau khi nhận diện ISSN, hệ thống tra cứu danh mục SCImago được quản trị viên cập nhật. Quartile chỉ là dữ liệu tham chiếu để chọn luật. Số giờ cuối cùng do Rule Engine quyết định dựa trên năm học, loại hoạt động, loại công bố, quartile, vai trò tác giả và các điều kiện của luật.")
    add_table(doc, ["Thành phần", "Mô hình hoặc kỹ thuật", "Vai trò"], [
        ["Language ID", "XLM-R fine-tune và heuristic", "Nhận diện bốn ngôn ngữ"],
        ["Vietnamese classifier", "PhoBERT fine-tune", "Phân loại tài liệu tiếng Việt"],
        ["Non-Vietnamese classifier", "XLM-R fine-tune", "Phân loại tài liệu tiếng Anh, Trung và Nga"],
        ["NER", "XLM-R token classification", "Trích xuất các trường metadata"],
        ["OCR", "Vision model qua API", "Đọc PDF dạng ảnh"],
        ["Business layer", "ISSN catalog và Rule Engine", "Xác minh nguồn và tính giờ"],
    ], widths=[1.45, 2.25, 2.65])
    add_caption(doc, "Bảng 2.1. Thành phần AI và vai trò trong hệ thống")

    add_page_break(doc)
    add_heading(doc, "CHƯƠNG 3. PHÂN TÍCH BÀI TOÁN VÀ DỮ LIỆU", 1)
    add_heading(doc, "3.1. Nguồn dữ liệu", 2)
    add_paragraph(doc, "Dữ liệu được tổng hợp từ tài liệu minh chứng nội bộ trong dự án, metadata học thuật từ OpenAlex, thông tin DOI từ Crossref, HTML của nhà xuất bản, dữ liệu tạp chí SCImago và các tệp phân công giảng dạy PDF/DOCX. Các quy định về chế độ làm việc của giảng viên và nghiên cứu viên được dùng để xác định mã nghiệp vụ và luật quy đổi, không dùng làm dữ liệu huấn luyện văn bản.")
    add_heading(doc, "3.2. Bộ nhãn phân loại tài liệu", 2)
    add_table(doc, ["Nhãn", "Ý nghĩa"], [
        ["JOURNAL_ARTICLE", "Bài báo đăng trên tạp chí khoa học."],
        ["CONFERENCE_PAPER", "Bài báo hoặc báo cáo trong kỷ yếu hội thảo."],
        ["THESIS", "Luận văn hoặc luận án."],
        ["TEXTBOOK", "Giáo trình hoặc sách phục vụ giảng dạy."],
        ["RESEARCH_REPORT", "Báo cáo nghiên cứu hoặc báo cáo khoa học."],
        ["TEACHING_ASSIGNMENT", "Bảng phân công hoặc thống kê nhiệm vụ giảng dạy."],
        ["OTHER", "Tài liệu không thuộc các nhóm trên."],
    ], widths=[2.0, 4.35])
    add_caption(doc, "Bảng 3.1. Nhãn phân loại loại tài liệu")
    add_heading(doc, "3.3. Nhãn NER", 2)
    add_table(doc, ["Nhãn", "Trường thông tin"], [
        ["B-TITLE, I-TITLE", "Tiêu đề"],
        ["B-AUTHOR, I-AUTHOR", "Tác giả"],
        ["B-DOI, I-DOI", "DOI"],
        ["B-ISSN, I-ISSN", "ISSN"],
        ["B-JOURNAL, I-JOURNAL", "Tên tạp chí"],
        ["B-YEAR, I-YEAR", "Năm xuất bản"],
        ["O", "Token không thuộc thực thể"],
    ], widths=[2.3, 4.05])
    add_caption(doc, "Bảng 3.2. Bộ nhãn BIO cho mô hình NER")
    add_heading(doc, "3.4. Làm sạch và chuẩn hóa dữ liệu", 2)
    for item in [
        "Chuẩn hóa Unicode, khoảng trắng và các ký tự điều khiển.",
        "Chuẩn hóa DOI về dạng 10.xxxx/..., ISSN về dạng XXXX-XXXX và năm về số nguyên.",
        "Loại bản ghi trùng theo DOI, OpenAlex ID hoặc độ tương đồng nội dung.",
        "Kiểm tra tài liệu rỗng, tài liệu scan và gắn cờ cần OCR.",
        "Kiểm tra nhãn bằng title, abstract, source_type và metadata nguồn.",
        "Chia dữ liệu thành train, validation và test sau khi loại trùng.",
    ]:
        add_number(doc, item)
    add_heading(doc, "3.5. Quy trình gán nhãn", 2)
    add_paragraph(doc, "Nhãn ban đầu được tạo từ metadata nguồn và các tài liệu đã biết loại. Các mẫu khó, mẫu thiếu metadata hoặc mẫu có khả năng nhầm giữa bài báo tạp chí và hội thảo được kiểm tra lại thủ công. Với NER, vị trí thực thể được ánh xạ từ metadata vào token, sau đó rà soát các trường hợp xuống dòng hoặc tách DOI sai.")

    add_page_break(doc)
    add_heading(doc, "CHƯƠNG 4. KIẾN TRÚC VÀ XÂY DỰNG MÔ HÌNH", 1)
    add_heading(doc, "4.1. Kiến trúc pipeline AI", 2)
    add_code_block(doc, "URL/DOI/PDF/DOCX\n      ↓\nParser HTML, Crossref hoặc trích xuất PDF/DOCX\n      ↓\nOCR nếu tài liệu là ảnh scan\n      ↓\nXLM-R nhận diện ngôn ngữ\n      ↓\nPhoBERT cho tiếng Việt hoặc XLM-R cho ngôn ngữ khác\n      ↓\nXLM-R NER trích xuất metadata\n      ↓\nTra ISSN, nguồn công bố và quartile\n      ↓\nRule Engine chọn luật quy đổi\n      ↓\nTự động điền bản kê khai và tính giờ")
    add_heading(doc, "4.2. Mô hình phân loại", 2)
    add_paragraph(doc, "Mô hình phân loại được xây dựng bằng cách giữ encoder Transformer đã huấn luyện trước, thay classification head bằng số lớp tương ứng với bộ nhãn và fine-tune trên dữ liệu của dự án. Loss chính là Cross-Entropy; class-weighted loss và oversampling chỉ được áp dụng cho tập train để giảm ảnh hưởng của nhãn ít mẫu.")
    add_heading(doc, "4.3. Mô hình NER", 2)
    add_paragraph(doc, "Mô hình NER sử dụng XLM-R làm encoder và token-classification head. Tokenizer được cấu hình theo cơ chế is_split_into_words; nhãn BIO được căn chỉnh theo word id. Các token đặc biệt hoặc token phụ của cùng một từ không được tính vào loss.")
    add_heading(doc, "4.4. Cơ chế dự phòng và kiểm soát kết quả", 2)
    add_paragraph(doc, "Kết quả mô hình được kiểm tra bằng ngưỡng độ tin cậy. Nếu confidence thấp, hệ thống chuyển sang heuristic hoặc LLM/API dự phòng. Mọi kết quả vẫn phải qua bước chuẩn hóa, kiểm tra DOI/ISSN, đối chiếu danh mục nguồn và Rule Engine. Vì vậy, API không được tự quyết định quartile hoặc số giờ.")
    add_heading(doc, "4.5. Tích hợp với hệ thống nghiệp vụ", 2)
    add_paragraph(doc, "AI Service trả về loại tài liệu, ngôn ngữ, các trường metadata, độ tin cậy, mô hình đã chạy và trạng thái cần kiểm tra. Backend lưu kết quả vào bản kê khai, tra cứu luật theo năm học và tính số giờ. Người quản lý có thể sửa kết quả khi AI đọc sai; người dùng có thể phản hồi nếu bản kê khai được tạo từ file phân công chưa chính xác.")

    add_page_break(doc)
    add_heading(doc, "CHƯƠNG 5. NGHIÊN CỨU VÀ THỰC NGHIỆM CÁC MÔ HÌNH AI", 1)
    add_paragraph(doc, "Chương này trình bày bài toán thực nghiệm, cấu hình mô hình, dữ liệu và nhãn, kết quả đánh giá, phân tích lỗi và lựa chọn phương án tích hợp vào hệ thống.")
    add_heading(doc, "5.1. Phát biểu bài toán và lý do lựa chọn phương pháp", 2)
    add_heading(doc, "5.1.1. Bài toán cần giải quyết", 3)
    add_paragraph(doc, "Đầu vào là đường liên kết, DOI hoặc tệp minh chứng. Đầu ra gồm ngôn ngữ tài liệu, loại tài liệu, các trường metadata, nguồn công bố, quartile, mã luật và số giờ quy đổi. Đối với tệp phân công giảng dạy, đầu vào là một tệp PDF hoặc Word có nhiều dòng; đầu ra là danh sách dòng đã đối chiếu với từng tài khoản giảng viên và số giờ tương ứng.")
    add_heading(doc, "5.1.2. Lý do lựa chọn mô hình", 3)
    add_paragraph(doc, "PhoBERT được lựa chọn cho tiếng Việt vì được huấn luyện trước trên văn bản tiếng Việt. XLM-R được dùng cho nhận diện ngôn ngữ, tài liệu tiếng Anh, tiếng Trung, tiếng Nga và NER vì có khả năng xử lý đa ngôn ngữ. Cách tách mô hình theo ngôn ngữ giúp tránh dùng một mô hình duy nhất cho mọi loại tài liệu và cho phép đánh giá riêng hiệu quả của PhoBERT trên tiếng Việt.")
    add_heading(doc, "5.1.3. Câu hỏi nghiên cứu", 3)
    for item in [
        "Mô hình XLM-R có nhận diện đúng bốn ngôn ngữ trên bộ dữ liệu đã chuẩn hóa không?",
        "PhoBERT tiếng Việt và XLM-R đa ngôn ngữ phân loại tài liệu với độ chính xác như thế nào?",
        "Mô hình NER có trích xuất đúng các trường DOI, ISSN, tiêu đề, tác giả, tạp chí và năm không?",
        "Việc kết hợp mô hình với metadata nguồn, heuristic và Rule Engine có làm giảm lỗi quy đổi không?",
        "Các loại tài liệu nào cần chuyển sang người quản lý kiểm tra?",
    ]:
        add_number(doc, item)

    add_heading(doc, "5.2. Quy trình xử lý và tạo kết quả", 2)
    add_heading(doc, "5.2.1. Chuẩn bị đầu vào", 3)
    add_paragraph(doc, "Với URL hoặc DOI, hệ thống ưu tiên lấy metadata từ Crossref, HTML của nhà xuất bản và các nguồn bổ sung. Với PDF hoặc DOCX, hệ thống đọc nội dung trực tiếp. Nếu nội dung trích xuất quá ít, PDF được chuyển sang OCR. Tất cả đầu vào sau đó được đưa về dạng văn bản chuẩn hóa.")
    add_heading(doc, "5.2.2. Nhận diện ngôn ngữ và phân loại", 3)
    add_paragraph(doc, "XLM-R Language ID dự đoán ngôn ngữ trước. Khi kết quả là tiếng Việt, bộ định tuyến chọn PhoBERT. Khi kết quả là tiếng Anh, tiếng Trung hoặc tiếng Nga, bộ định tuyến chọn XLM-R. Nếu mô hình không có checkpoint hoặc confidence dưới ngưỡng, hệ thống dùng heuristic và đánh dấu cần kiểm tra.")
    add_heading(doc, "5.2.3. Trích xuất và xác minh metadata", 3)
    add_paragraph(doc, "XLM-R NER nhận diện các trường trong văn bản. Sau đó, bộ chuẩn hóa kiểm tra định dạng DOI, ISSN và năm. Metadata lấy từ URL được so sánh với dữ liệu trích xuất trong tài liệu để hạn chế việc lấy nhầm tiêu đề hoặc tác giả.")
    add_heading(doc, "5.2.4. Xác định quartile và quy đổi", 3)
    add_paragraph(doc, "ISSN được dùng để tra cứu danh mục SCImago cục bộ theo snapshot năm. Kết quả quartile được kết hợp với nguồn công bố, năm học và loại hoạt động để chọn ConversionRule. Rule Engine mới là thành phần quyết định số giờ cuối cùng.")

    add_heading(doc, "5.3. Các cấu hình thực nghiệm", 2)
    add_heading(doc, "5.3.1. Các cấu hình được so sánh", 3)
    add_table(doc, ["Mã", "Cấu hình", "Nhiệm vụ", "Vai trò"], [
        ["M1", "XLM-R Language ID", "Nhận diện ngôn ngữ", "Chọn nhánh xử lý"],
        ["M2", "PhoBERT fine-tune", "Phân loại tài liệu tiếng Việt", "Phân loại 5 lớp hiện có đủ mẫu"],
        ["M3", "XLM-R document type", "Phân loại tài liệu đa ngôn ngữ", "Phân loại 7 nhãn"],
        ["M4", "XLM-R NER", "Trích xuất metadata", "Gán nhãn BIO theo token"],
        ["M5", "Heuristic fallback", "Kiểm tra định dạng và từ khóa", "Dự phòng khi confidence thấp"],
        ["M6", "LLM/API fallback", "OCR và xử lý tài liệu khó đọc", "Không tự quyết định Q hoặc số giờ"],
    ], widths=[0.55, 1.75, 2.05, 2.0])
    add_caption(doc, "Bảng 5.1. Các cấu hình AI trong thực nghiệm")
    add_heading(doc, "5.3.2. Cách đọc kết quả", 3)
    add_paragraph(doc, "Accuracy cho biết tỷ lệ mẫu được dự đoán đúng. Precision cho biết trong các mẫu được dự đoán vào một nhãn, có bao nhiêu mẫu đúng. Recall cho biết mô hình tìm được bao nhiêu mẫu thực sự thuộc nhãn. Macro-F1 tính trung bình F1 giữa các nhãn và phù hợp khi dữ liệu mất cân bằng. Với NER, Precision, Recall và F1 được tính ở mức thực thể hoàn chỉnh.")
    add_heading(doc, "5.3.3. Thiết lập fine-tune", 3)
    add_table(doc, ["Thành phần", "Thiết lập"], [
        ["Mô hình nền", "FacebookAI/xlm-roberta-base hoặc vinai/phobert-base"],
        ["Số epoch", "4 epoch cho phân loại và NER"],
        ["Batch size", "8 mẫu mỗi thiết bị"],
        ["Độ dài tối đa", "512 token"],
        ["Loss", "Cross-Entropy; có thể dùng class-weighted loss"],
        ["Chọn checkpoint", "Macro-F1 trên validation"],
        ["Chia dữ liệu", "70% train, 15% validation, 15% test"],
    ], widths=[1.65, 4.7])
    add_caption(doc, "Bảng 5.2. Thiết lập fine-tune các mô hình")
    add_heading(doc, "5.3.4. Kiểm soát dữ liệu mất cân bằng", 3)
    add_paragraph(doc, "Oversampling và class-weighted loss chỉ được áp dụng trên tập train. Tập validation và test không được nhân bản hoặc cân bằng lại. Vì vậy, kết quả đánh giá vẫn phản ánh phân bố dữ liệu kiểm thử thực tế.")

    add_heading(doc, "5.4. Xây dựng bộ dữ liệu và nhãn đánh giá", 2)
    add_heading(doc, "5.4.1. Nguồn dữ liệu và quy mô", 3)
    add_table(doc, ["Corpus", "Nguồn", "Trường chính", "Nhãn", "Quy mô"], [
        ["Document type đa ngôn ngữ", "OpenAlex và tài liệu dự án", "text, label, language, DOI, title", "7 nhãn", "2.985 mẫu; test 449"],
        ["Document type tiếng Việt", "OpenAlex và corpus tiếng Việt", "text, label, language, title", "5 lớp đủ mẫu hiện tại", "635 mẫu; test 96"],
        ["Language ID", "Hugging Face: https://huggingface.co/datasets/minhleduc/multilang-classify-dataset-02; đã chuẩn hóa tại data/external/language_id", "text, label", "4 ngôn ngữ", "6.000 mẫu; test 1.000"],
        ["Evidence classification", "Minh chứng nội bộ", "document_text, reference_label, metadata", "Mã nghiệp vụ", "16 mẫu"],
        ["Evidence NER", "Minh chứng nội bộ", "tokens, ner_tags, metadata", "BIO", "16 mẫu"],
    ], widths=[1.45, 1.45, 1.75, 1.0, 0.7], font_size=8.7)
    add_caption(doc, "Bảng 5.3. Nguồn dữ liệu và quy mô các corpus")
    add_heading(doc, "5.4.2. Phân bố nhãn document type đa ngôn ngữ", 3)
    add_table(doc, ["Nhãn", "Train", "Validation", "Test", "Tổng"], [
        ["JOURNAL_ARTICLE", "403", "86", "86", "575"],
        ["CONFERENCE_PAPER", "314", "68", "68", "450"],
        ["THESIS", "344", "74", "74", "492"],
        ["TEXTBOOK", "350", "75", "75", "500"],
        ["RESEARCH_REPORT", "399", "86", "86", "571"],
        ["TEACHING_ASSIGNMENT", "13", "3", "3", "19"],
        ["OTHER", "264", "57", "57", "378"],
        ["Tổng cộng", "2.087", "449", "449", "2.985"],
    ], widths=[2.25, 1.0, 1.0, 1.0, 1.0])
    add_caption(doc, "Bảng 5.4. Phân bố nhãn của corpus XLM-R document type")
    add_paragraph(doc, "Nhãn TEACHING_ASSIGNMENT mới có 19 mẫu, thấp hơn rõ rệt so với các nhãn còn lại. Đây là nguồn gây thiên lệch chính và cần được bổ sung bằng các tệp phân công giảng dạy thật đã được quản lý kiểm tra.")
    add_heading(doc, "5.4.3. Phân bố nhãn tiếng Việt cho PhoBERT", 3)
    add_table(doc, ["Nhãn", "Train", "Validation", "Test", "Tổng"], [
        ["JOURNAL_ARTICLE", "140", "30", "30", "200"],
        ["THESIS", "74", "16", "16", "106"],
        ["RESEARCH_REPORT", "137", "30", "30", "197"],
        ["TEACHING_ASSIGNMENT", "13", "3", "3", "19"],
        ["OTHER", "79", "17", "17", "113"],
        ["Tổng cộng", "443", "96", "96", "635"],
    ], widths=[2.25, 1.0, 1.0, 1.0, 1.0])
    add_caption(doc, "Bảng 5.5. Phân bố nhãn tiếng Việt dùng cho PhoBERT")
    add_paragraph(doc, "Bộ tiếng Việt hiện có năm lớp đủ mẫu để đánh giá. CONFERENCE_PAPER và TEXTBOOK vẫn thuộc hệ nhãn thiết kế bảy lớp nhưng chưa đủ dữ liệu tiếng Việt để đưa vào kết luận thực nghiệm của PhoBERT.")
    add_heading(doc, "5.4.4. Phân bố dữ liệu nhận diện ngôn ngữ", 3)
    add_table(doc, ["Ngôn ngữ", "Train", "Validation", "Test", "Tổng"], [
        ["Vietnamese", "1.000", "250", "250", "1.500"],
        ["English", "1.000", "250", "250", "1.500"],
        ["Russian", "1.000", "250", "250", "1.500"],
        ["Chinese", "1.000", "250", "250", "1.500"],
        ["Tổng cộng", "4.000", "1.000", "1.000", "6.000"],
    ], widths=[2.25, 1.0, 1.0, 1.0, 1.0])
    add_caption(doc, "Bảng 5.6. Phân bố dữ liệu Language ID")
    add_heading(doc, "5.4.5. Dữ liệu NER nội bộ", 3)
    add_table(doc, ["Nhãn", "Ý nghĩa"], [
        ["B-TITLE, I-TITLE", "Tiêu đề"],
        ["B-AUTHOR, I-AUTHOR", "Tác giả"],
        ["B-DOI, I-DOI", "DOI"],
        ["B-YEAR, I-YEAR", "Năm xuất bản"],
        ["B-SOURCE, I-SOURCE", "Tên nguồn hoặc tạp chí"],
        ["O", "Token không thuộc thực thể"],
    ], widths=[2.3, 4.05])
    add_caption(doc, "Bảng 5.7. Bộ nhãn BIO của Evidence NER")
    add_paragraph(doc, "Evidence NER hiện chỉ có 16 mẫu nội bộ và 3 mẫu trong test. Kết quả NER được dùng để kiểm tra pipeline và phát hiện lỗi, chưa đủ cơ sở để khẳng định năng lực tổng quát của mô hình trên mọi bố cục tài liệu.")

    add_heading(doc, "5.5. Kết quả thực nghiệm", 2)
    add_heading(doc, "5.5.1. Kết quả phân loại ngôn ngữ", 3)
    add_table(doc, ["Mô hình", "Tập test", "Accuracy", "Precision macro", "Recall macro", "F1 macro"], [
        ["XLM-R Language ID", "1.000", "100,00%", "100,00%", "100,00%", "100,00%"],
    ], widths=[1.75, 0.8, 1.0, 1.15, 1.0, 0.9], font_size=8.8)
    add_caption(doc, "Bảng 5.8. Kết quả nhận diện ngôn ngữ")
    add_paragraph(doc, "Kết quả 100% được ghi nhận trên bộ test bốn ngôn ngữ đã cân bằng và chuẩn hóa. Kết quả này cho thấy mô hình phân biệt tốt trong điều kiện dữ liệu hiện tại, nhưng cần được kiểm tra thêm trên tài liệu thực tế có trộn ngôn ngữ, tiêu đề ngắn hoặc chất lượng OCR thấp.")
    add_heading(doc, "5.5.2. Kết quả phân loại loại tài liệu", 3)
    add_table(doc, ["Mô hình", "Tập test", "Accuracy", "Precision macro", "Recall macro", "F1 macro"], [
        ["PhoBERT tiếng Việt - 5 lớp", "96", "76,04%", "78,93%", "78,25%", "78,32%"],
        ["XLM-R document type - 7 nhãn", "449", "70,23%", "72,53%", "73,36%", "72,60%"],
    ], widths=[1.75, 0.8, 1.0, 1.15, 1.0, 0.9], font_size=8.8)
    add_caption(doc, "Bảng 5.9. Kết quả phân loại loại tài liệu")
    add_paragraph(doc, "PhoBERT đạt kết quả cao hơn XLM-R trên bộ test tiếng Việt hiện tại. Tuy nhiên, hai kết quả không phải phép so sánh hoàn toàn cùng điều kiện vì PhoBERT được đánh giá trên năm lớp và 96 mẫu, trong khi XLM-R được đánh giá trên bảy nhãn và 449 mẫu. Cần bổ sung CONFERENCE_PAPER và TEXTBOOK tiếng Việt trước khi kết luận cho toàn bộ bảy nhãn.")
    add_heading(doc, "5.5.3. Kết quả trích xuất NER", 3)
    add_table(doc, ["Mô hình", "Test", "Precision", "Recall", "F1", "Nhận xét"], [
        ["XLM-R NER", "3 mẫu nội bộ", "0,00%", "0,00%", "0,00%", "Chưa đủ dữ liệu để kết luận"],
    ], widths=[1.3, 1.0, 0.9, 0.9, 0.7, 1.55], font_size=8.7)
    add_caption(doc, "Bảng 5.10. Kết quả kiểm thử XLM-R NER")
    add_paragraph(doc, "Kết quả NER bằng 0% trên ba mẫu test không nên được diễn giải là mô hình chắc chắn không hoạt động. Nguyên nhân có thể đến từ kích thước dữ liệu quá nhỏ, tokenization, nhãn BIO chưa đủ đa dạng hoặc vị trí metadata không khớp với văn bản. Cần gán nhãn bổ sung và đánh giá lại trên test độc lập lớn hơn.")
    add_heading(doc, "5.5.4. Đánh giá pipeline đầu cuối", 3)
    add_table(doc, ["Bước", "Đầu vào", "Tiêu chí kiểm tra", "Kết quả cần lưu"], [
        ["Đọc tài liệu", "URL, PDF, DOCX", "Có văn bản hoặc cờ OCR", "Text, số trang, loại file"],
        ["Language ID", "Text chuẩn hóa", "Đúng ngôn ngữ", "Language, confidence"],
        ["Document type", "Text và ngôn ngữ", "Đúng nhãn tài liệu", "Label, confidence"],
        ["NER", "Text", "Đúng trường metadata", "Title, author, DOI, ISSN, journal, year"],
        ["Tra cứu nguồn", "ISSN, tên tạp chí", "Khớp snapshot", "Source, quartile, năm"],
        ["Quy đổi", "Mã luật và điều kiện", "Đúng số giờ", "Rule code, hours, review status"],
    ], widths=[1.15, 1.55, 1.8, 1.9], font_size=8.8)
    add_caption(doc, "Bảng 5.11. Kế hoạch đánh giá pipeline đầu cuối")
    add_heading(doc, "5.5.5. Phân tích lỗi", 3)
    add_table(doc, ["Nhóm lỗi", "Nguyên nhân", "Biện pháp xử lý"], [
        ["Sai loại tài liệu", "Tiêu đề ngắn, metadata thiếu hoặc nhãn gần nhau", "Bổ sung mẫu khó, class weight và ngưỡng review"],
        ["Sai ngôn ngữ", "Tài liệu trộn tiếng hoặc OCR nhiễu", "Dùng thêm đoạn văn dài và heuristic ký tự"],
        ["Thiếu DOI/ISSN", "PDF scan hoặc trang nhà xuất bản chặn truy cập", "OCR, Crossref và yêu cầu quản lý kiểm tra"],
        ["Sai tác giả", "Tên bị xuống dòng hoặc có nhiều cách viết", "Chuẩn hóa tên và đối chiếu tài khoản"],
        ["Sai quartile", "ISSN không khớp hoặc khác năm xếp hạng", "Dùng snapshot theo năm và không tự động chốt khi thiếu dữ liệu"],
        ["Sai số giờ", "Nhầm đơn vị tín chỉ, tiết hoặc vai trò tác giả", "Rule Engine và kiểm tra điều kiện luật"],
    ], widths=[1.35, 2.45, 2.6], font_size=8.8)
    add_caption(doc, "Bảng 5.12. Phân tích các nhóm lỗi chính")
    add_heading(doc, "5.5.6. Lựa chọn phương án tích hợp", 3)
    add_paragraph(doc, "Phương án tích hợp được chọn là XLM-R Language ID, PhoBERT cho tài liệu tiếng Việt, XLM-R cho tài liệu tiếng Anh, tiếng Trung và tiếng Nga, cùng XLM-R NER cho trích xuất trường. Heuristic được giữ làm dự phòng. LLM/API chỉ xử lý OCR hoặc trường hợp confidence thấp; kết quả cuối cùng phải được xác minh bởi dữ liệu nguồn và luật nghiệp vụ.")

    add_heading(doc, "5.6. Kết luận chương", 2)
    add_paragraph(doc, "Thực nghiệm đã xây dựng được pipeline AI có thể nhận diện ngôn ngữ, phân loại tài liệu, trích xuất metadata và chuyển kết quả sang quy trình tra cứu quartile và quy đổi giờ. Kết quả phân loại hiện đạt trên 70% ở cả PhoBERT và XLM-R. Điểm hạn chế lớn nhất là dữ liệu NER và nhãn TEACHING_ASSIGNMENT còn ít, do đó hệ thống vẫn cần cơ chế kiểm tra của quản lý đối với các kết quả có độ tin cậy thấp.")

    add_heading(doc, "CHƯƠNG 6. KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN", 1)
    add_heading(doc, "6.1. Kết quả đạt được", 2)
    add_bullet(doc, "Xây dựng pipeline phân tích minh chứng từ URL, DOI, PDF và DOCX.")
    add_bullet(doc, "Tách mô hình theo ngôn ngữ: PhoBERT cho tiếng Việt và XLM-R cho các ngôn ngữ còn lại.")
    add_bullet(doc, "Xây dựng mô hình XLM-R NER cho các trường metadata chính.")
    add_bullet(doc, "Kết hợp AI với Crossref, danh mục ISSN/SCImago và Rule Engine.")
    add_bullet(doc, "Bổ sung OCR cho tài liệu scan và cơ chế kiểm tra khi độ tin cậy thấp.")
    add_heading(doc, "6.2. Hạn chế", 2)
    add_bullet(doc, "Dữ liệu NER nội bộ còn nhỏ và chưa bao phủ nhiều bố cục PDF.")
    add_bullet(doc, "Nhãn TEACHING_ASSIGNMENT chưa cân bằng với các nhãn khác.")
    add_bullet(doc, "Kết quả quartile phụ thuộc snapshot dữ liệu xếp hạng theo từng năm.")
    add_bullet(doc, "OCR và LLM/API có thể làm tăng thời gian xử lý và cần kiểm soát chi phí.")
    add_heading(doc, "6.3. Hướng phát triển", 2)
    add_bullet(doc, "Bổ sung dữ liệu thật đã được quản lý xác nhận cho từng loại tài liệu.")
    add_bullet(doc, "Mở rộng dữ liệu NER và kiểm thử theo từng ngôn ngữ, định dạng file.")
    add_bullet(doc, "Tự động cập nhật snapshot xếp hạng theo năm và lưu lịch sử thay đổi.")
    add_bullet(doc, "Đánh giá riêng độ chính xác của DOI, ISSN, quartile và số giờ cuối cùng.")

    add_heading(doc, "TÀI LIỆU THAM KHẢO", 1)
    references = [
        "[1] VinAI, PhoBERT - Pre-trained language models for Vietnamese.",
        "[2] Facebook AI, XLM-RoBERTa: FacebookAI/xlm-roberta-base.",
        "[3] Hugging Face, Transformers Documentation.",
        "[4] OpenAlex API, metadata học thuật và thông tin công bố.",
        "[5] Crossref REST API, metadata DOI.",
        "[6] SCImago Journal and Country Rank, dữ liệu xếp hạng tạp chí theo ISSN.",
        "[7] Hai dự thảo quy định về chế độ làm việc đối với giảng viên và nghiên cứu viên Viện Việt Nam học ngày 16.10.2026.",
    ]
    for item in references:
        add_paragraph(doc, item)

    merge_into_single_chapter(doc)
    enrich_like_reference_report(doc)
    consolidate_major_sections(doc)
    simplify_subsections(doc)
    doc.save(OUTPUT)
    print(OUTPUT)


if __name__ == "__main__":
    build()
