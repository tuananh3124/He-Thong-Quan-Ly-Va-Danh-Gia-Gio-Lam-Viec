from PIL import Image, ImageDraw, ImageFont


OUT = r"D:\DOANTOTNGHIEP\ai-system-architecture.png"
W, H = 1800, 1260


def get_font(size, bold=False):
    path = r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf"
    return ImageFont.truetype(path, size)


def centered(draw, box, text, font, fill="#111827", gap=5):
    x1, y1, x2, y2 = box
    bbox = draw.textbbox((0, 0), text, font=font)
    draw.text(((x1 + x2 - (bbox[2] - bbox[0])) / 2, y1), text, font=font, fill=fill)


def box(draw, x, y, w, h, title, lines, fill, dashed=False):
    outline = "#475569"
    draw.rounded_rectangle((x, y, x + w, y + h), radius=10, fill=fill, outline=outline, width=2)
    if dashed:
        for i in range(x, x + w, 14):
            draw.line((i, y, min(i + 7, x + w), y), fill=outline, width=2)
            draw.line((i, y + h, min(i + 7, x + w), y + h), fill=outline, width=2)
        for i in range(y, y + h, 14):
            draw.line((x, i, x, min(i + 7, y + h)), fill=outline, width=2)
            draw.line((x + w, i, x + w, min(i + 7, y + h)), fill=outline, width=2)
    title_font = get_font(18, True)
    text_font = get_font(16)
    centered(draw, (x, y + 16, x + w, y + 40), title, title_font)
    for index, line in enumerate(lines):
        centered(draw, (x, y + 48 + index * 22, x + w, y + 70 + index * 22), line, text_font, "#334155")


def arrow(draw, x1, y1, x2, y2, label=None):
    draw.line((x1, y1, x2, y2), fill="#334155", width=3)
    import math
    angle = math.atan2(y2 - y1, x2 - x1)
    size = 11
    left = (x2 - size * math.cos(angle - 0.5), y2 - size * math.sin(angle - 0.5))
    right = (x2 - size * math.cos(angle + 0.5), y2 - size * math.sin(angle + 0.5))
    draw.polygon([(x2, y2), left, right], fill="#334155")
    if label:
        font = get_font(14)
        bbox = draw.textbbox((0, 0), label, font=font)
        draw.text(((x1 + x2 - bbox[2]) / 2, (y1 + y2) / 2 - 24), label, font=font, fill="#475569")


img = Image.new("RGB", (W, H), "white")
draw = ImageDraw.Draw(img)
title_font = get_font(30, True)
lane_font = get_font(21, True)
small_font = get_font(16)

centered(draw, (0, 20, W, 60), "CẤU TRÚC HỆ THỐNG AI", title_font)
centered(draw, (0, 65, W, 95), "Hệ thống quản lý giờ làm việc tiêu chuẩn", get_font(16), "#475569")

draw.rounded_rectangle((35, 110, 1765, 730), radius=14, fill="#f8fafc", outline="#cbd5e1", width=2)
draw.text((65, 130), "Luồng A — Phân tích bài báo và minh chứng khoa học", font=lane_font, fill="#1e3a8a")

box(draw, 65, 185, 230, 92, "Đầu vào", ["DOI, URL, PDF, DOCX"], "#e0f2fe")
box(draw, 350, 185, 250, 92, "Đọc và chuẩn hóa", ["Crossref, HTML, parser", "PDF/DOCX, Unicode"], "#e0f2fe")
box(draw, 655, 185, 220, 92, "OCR dự phòng", ["Chỉ dùng với PDF scan", "hoặc văn bản quá ít"], "#f1f5f9", True)
box(draw, 930, 185, 220, 92, "XLM-R Language ID", ["Nhận diện Việt, Anh,", "Trung và Nga"], "#ede9fe")
box(draw, 1205, 185, 220, 92, "Bộ định tuyến", ["Chọn mô hình theo", "ngôn ngữ đầu vào"], "#ede9fe")
arrow(draw, 295, 231, 350, 231)
arrow(draw, 600, 231, 655, 231)
arrow(draw, 875, 231, 930, 231)
arrow(draw, 1150, 231, 1205, 231)

box(draw, 1060, 350, 250, 96, "PhoBERT fine-tune", ["Tài liệu tiếng Việt", "Phân loại loại tài liệu"], "#ede9fe")
box(draw, 1360, 350, 250, 96, "XLM-R fine-tune", ["Tiếng Anh, Trung, Nga", "Phân loại đa ngôn ngữ"], "#ede9fe")
arrow(draw, 1315, 277, 1185, 350, "Tiếng Việt")
arrow(draw, 1315, 277, 1485, 350, "Ngôn ngữ khác")

box(draw, 1420, 515, 270, 96, "XLM-R NER", ["BIO: TITLE, AUTHOR, DOI,", "ISSN, JOURNAL, YEAR"], "#ede9fe")
arrow(draw, 1185, 446, 1490, 515)
arrow(draw, 1485, 446, 1570, 515)

box(draw, 65, 515, 270, 96, "Kiểm tra metadata", ["Chuẩn hóa DOI, ISSN,", "tác giả, tiêu đề, năm"], "#dcfce7")
box(draw, 405, 515, 270, 96, "Nguồn công bố", ["Crossref, OpenAlex và", "HTML nhà xuất bản"], "#dcfce7")
box(draw, 745, 515, 270, 96, "Xếp hạng tạp chí", ["Tra ISSN trong SCImago", "snapshot theo năm"], "#dcfce7")
box(draw, 1085, 515, 270, 96, "Rule Engine", ["Chọn luật theo năm, loại", "công bố, Q và vai trò"], "#fef3c7")
box(draw, 1420, 650, 270, 50, "Tự điền bản kê khai và tính giờ", [], "#fef3c7")
arrow(draw, 1420, 563, 1355, 563)
arrow(draw, 1085, 563, 1015, 563)
arrow(draw, 745, 563, 675, 563)
arrow(draw, 405, 563, 335, 563)
arrow(draw, 1355, 563, 1355, 675)
arrow(draw, 1355, 675, 1420, 675)

draw.rounded_rectangle((35, 765, 1765, 1035), radius=14, fill="#f8fafc", outline="#cbd5e1", width=2)
draw.text((65, 785), "Luồng B — Phân tích file phân công giảng dạy", font=lane_font, fill="#1e3a8a")
box(draw, 65, 855, 260, 92, "Quản lý tải lên", ["Một file PDF hoặc Word", "phân công giảng dạy"], "#e0f2fe")
box(draw, 390, 855, 270, 92, "Đọc và trích xuất dòng", ["Môn học, lý thuyết, thực hành,", "tự học và tín chỉ"], "#e0f2fe")
box(draw, 725, 855, 270, 92, "Đối chiếu tài khoản", ["Ghép tên hoặc mã cán bộ", "với người dùng hệ thống"], "#dcfce7")
box(draw, 1060, 855, 270, 92, "Quy đổi giờ giảng dạy", ["Tiết, tín chỉ, hướng dẫn", "và vai trò giảng viên"], "#fef3c7")
box(draw, 1395, 855, 270, 92, "Phản hồi và kiểm duyệt", ["Giảng viên phản hồi;", "quản lý chỉnh sửa khi cần"], "#dcfce7")
arrow(draw, 325, 901, 390, 901)
arrow(draw, 660, 901, 725, 901)
arrow(draw, 995, 901, 1060, 901)
arrow(draw, 1330, 901, 1395, 901)

draw.rounded_rectangle((35, 1080, 1765, 1200), radius=14, fill="#ffffff", outline="#cbd5e1", width=2)
draw.text((65, 1100), "Nguyên tắc kiểm soát", font=lane_font, fill="#1e3a8a")
draw.text((65, 1135), "PhoBERT và XLM-R tạo dự đoán; NER tạo trường thông tin; heuristic và LLM/API chỉ là phương án dự phòng.", font=small_font, fill="#334155")
draw.text((65, 1162), "Quartile, mã quy đổi và số giờ cuối cùng phải được xác minh bởi dữ liệu nguồn, Rule Engine và trạng thái kiểm duyệt.", font=small_font, fill="#334155")

img.save(OUT, "PNG")
print(OUT)
