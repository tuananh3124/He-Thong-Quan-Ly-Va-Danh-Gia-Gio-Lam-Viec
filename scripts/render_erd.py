from pathlib import Path
from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'So_do_CSDL_cap_nhat.png'
W, H = 3000, 2200

BG = '#fbf8f2'
HEADER = '#e7aa65'
HEADER_NEW = '#5eaa78'
BODY = '#f8dfb4'
BODY_NEW = '#dff1e3'
BORDER = '#765d42'
TEXT = '#382d22'
REL = '#746d63'
PK = '#f3c43d'
FK = '#4d86bd'

arial = 'C:/Windows/Fonts/arial.ttf'
arial_bold = 'C:/Windows/Fonts/arialbd.ttf'
consola = 'C:/Windows/Fonts/consola.ttf'
consola_bold = 'C:/Windows/Fonts/consolab.ttf'

FONT_TITLE = ImageFont.truetype(arial_bold, 34)
FONT_TABLE = ImageFont.truetype(arial_bold, 22)
FONT_FIELD = ImageFont.truetype(consola, 18)
FONT_FIELD_BOLD = ImageFont.truetype(consola_bold, 18)
FONT_NOTE = ImageFont.truetype(arial, 17)


tables = {
    'tenants': {
        'xy': (55, 100), 'w': 360,
        'rows': [('id', 'bigint', 'pk'), ('createdAt', 'timestamptz(6)', ''), ('updatedAt', 'timestamptz(6)', ''), ('businessName', 'varchar UNIQUE', '')],
    },
    'users': {
        'xy': (480, 75), 'w': 520,
        'rows': [('id', 'bigint', 'pk'), ('createdAt', 'timestamptz(6)', ''), ('updatedAt', 'timestamptz(6)', ''), ('role', 'varchar', ''), ('name', 'varchar', ''), ('email', 'varchar(254) UNIQUE', ''), ('password', 'varchar', ''), ('lastLoginAt', 'timestamp?', ''), ('tenantId', 'bigint', 'fk'), ('academicTitle', 'varchar?', ''), ('degree', 'varchar?', ''), ('staffCategory', 'varchar?', ''), ('managementRole', 'varchar?', '')],
    },
    'password_reset_tokens': {
        'xy': (1100, 100), 'w': 500,
        'rows': [('id', 'bigint', 'pk'), ('userId', 'bigint', 'fk'), ('tokenHash', 'varchar(64) UNIQUE', ''), ('expiresAt', 'timestamptz(6)', ''), ('usedAt', 'timestamptz(6)?', ''), ('createdAt', 'timestamptz(6)', '')],
    },
    'academic_years': {
        'xy': (1680, 100), 'w': 430,
        'rows': [('id', 'bigint', 'pk'), ('name', 'varchar UNIQUE', ''), ('startDate', 'timestamp', ''), ('endDate', 'timestamp', ''), ('isActive', 'boolean', '')],
    },
    'working_hour_norms': {
        'xy': (2190, 100), 'w': 640,
        'rows': [('id', 'bigint', 'pk'), ('academicYearId', 'bigint?', 'fk'), ('academicTitle', 'varchar', ''), ('degree', 'varchar', ''), ('teachingHoursNorm', 'double', ''), ('researchHoursNorm', 'double', ''), ('totalHoursNorm', 'double', '')],
    },
    'publication_classifications': {
        'xy': (55, 530), 'w': 520,
        'rows': [('id', 'bigint', 'pk'), ('name', 'varchar UNIQUE', ''), ('description', 'text?', ''), ('sources', 'publication_sources[]', '')],
    },
    'publication_sources': {
        'xy': (670, 530), 'w': 520,
        'rows': [('id', 'bigint', 'pk'), ('name', 'varchar', ''), ('classificationId', 'bigint', 'fk'), ('quartile', 'varchar? Q1-Q4', '')],
    },
    'conversion_rules': {
        'xy': (1290, 500), 'w': 650,
        'rows': [('id', 'bigint', 'pk'), ('code', 'varchar?', ''), ('label', 'varchar?', ''), ('activityType', 'varchar', ''), ('unit', 'varchar?', ''), ('minHours', 'double?', ''), ('maxHours', 'double?', ''), ('classificationId', 'bigint?', 'fk'), ('academicYearId', 'bigint?', 'fk'), ('hours', 'double', ''), ('priority', 'integer', ''), ('conditions', 'text?', ''), ('effectiveFrom/To', 'timestamp?', '')],
    },
    'author_allocation_rules': {
        'xy': (2050, 560), 'w': 520,
        'rows': [('id', 'bigint', 'pk'), ('roleType', 'varchar', ''), ('percentage', 'double', ''), ('description', 'text?', '')],
    },
    'declarations': {
        'xy': (55, 980), 'w': 720,
        'rows': [('id', 'bigint', 'pk'), ('userId', 'bigint', 'fk'), ('academicYearId', 'bigint', 'fk'), ('activityType', 'varchar', ''), ('name', 'varchar', ''), ('conversionRuleCode', 'varchar?', ''), ('quantity', 'double DEFAULT 1', ''), ('publicationYear', 'integer?', ''), ('doi', 'varchar?', ''), ('url', 'text?', ''), ('evidencePath', 'text?', ''), ('evidenceOriginalName', 'varchar?', ''), ('evidenceContentType', 'varchar?', ''), ('evidenceSize', 'integer?', ''), ('sourceId', 'bigint?', 'fk'), ('status', 'varchar', ''), ('aiConfidence', 'double?', ''), ('calculatedHours', 'double?', ''), ('createdAt', 'timestamptz(6)', ''), ('updatedAt', 'timestamptz(6)', ''), ('submittedAt', 'timestamp?', ''), ('reviewedAt', 'timestamp?', ''), ('reviewedById', 'bigint?', 'fk'), ('rejectionReason', 'text?', ''), ('feedbackStatus', 'varchar', ''), ('staffFeedback/managerResponse', 'text?', ''), ('aiRawResult', 'json?', ''), ('appliedRuleId', 'bigint?', 'fk'), ('appliedRuleSnapshot', 'json?', '')],
    },
    'declaration_authors': {
        'xy': (900, 1130), 'w': 560,
        'rows': [('id', 'bigint', 'pk'), ('declarationId', 'bigint', 'fk'), ('authorName', 'varchar', ''), ('userId', 'bigint?', 'fk'), ('roleType', 'varchar', ''), ('allocatedHours', 'double?', ''), ('allocationPercentage', 'double?', '')],
    },
    'notifications': {
        'xy': (1610, 1110), 'w': 650, 'new': True,
        'rows': [('id', 'bigint', 'pk'), ('userId', 'bigint', 'fk'), ('declarationId', 'bigint?', 'fk'), ('type', 'varchar', ''), ('title', 'varchar', ''), ('message', 'text', ''), ('isRead', 'boolean DEFAULT false', ''), ('createdAt', 'timestamptz(6)', '')],
    },
}


def table_height(rows):
    return 45 + len(rows) * 29 + 12


def center(table_name, side):
    info = tables[table_name]
    x, y = info['xy']
    w = info['w']
    h = table_height(info['rows'])
    if side == 'left':
        return (x, y + h // 2)
    if side == 'right':
        return (x + w, y + h // 2)
    if side == 'top':
        return (x + w // 2, y)
    return (x + w // 2, y + h)


def dashed_line(draw, points, fill=REL, width=3, dash=12):
    for start, end in zip(points, points[1:]):
        x1, y1 = start
        x2, y2 = end
        length = max(abs(x2 - x1), abs(y2 - y1))
        steps = max(1, int(length // dash))
        for i in range(steps):
            if i % 2 == 0:
                a = i / steps
                b = min(1, (i + 1) / steps)
                draw.line((x1 + (x2 - x1) * a, y1 + (y2 - y1) * a, x1 + (x2 - x1) * b, y1 + (y2 - y1) * b), fill=fill, width=width)


def relation(draw, source, target, source_side='right', target_side='left', color=REL):
    p1 = center(source, source_side)
    p2 = center(target, target_side)
    if source_side in ('right', 'left') and target_side in ('right', 'left'):
        mid_x = (p1[0] + p2[0]) // 2
        points = [p1, (mid_x, p1[1]), (mid_x, p2[1]), p2]
    else:
        mid_y = (p1[1] + p2[1]) // 2
        points = [p1, (p1[0], mid_y), (p2[0], mid_y), p2]
    dashed_line(draw, points, fill=color)
    draw.ellipse((p1[0] - 6, p1[1] - 6, p1[0] + 6, p1[1] + 6), outline=color, width=2)
    draw.line((p2[0] - 12, p2[1] - 8, p2[0], p2[1], p2[0] - 12, p2[1] + 8), fill=color, width=3)


def routed_relation(draw, points, color=REL):
    """Draw a manually routed relation so several 1-N links do not overlap."""
    dashed_line(draw, points, fill=color)
    p1 = points[0]
    p2 = points[-1]
    draw.ellipse((p1[0] - 6, p1[1] - 6, p1[0] + 6, p1[1] + 6), outline=color, width=2)
    draw.line((p2[0] - 12, p2[1] - 8, p2[0], p2[1], p2[0] - 12, p2[1] + 8), fill=color, width=3)


def draw_table(draw, name, info):
    x, y = info['xy']
    w = info['w']
    h = table_height(info['rows'])
    header = HEADER_NEW if info.get('new') else HEADER
    body = BODY_NEW if info.get('new') else BODY
    draw.rounded_rectangle((x, y, x + w, y + h), radius=10, fill=body, outline=BORDER, width=3)
    draw.rounded_rectangle((x, y, x + w, y + 45), radius=10, fill=header, outline=BORDER, width=3)
    draw.rectangle((x, y + 23, x + w, y + 45), fill=header)
    title = f'{name}  [MỚI]' if info.get('new') else name
    draw.text((x + 14, y + 11), title, font=FONT_TABLE, fill=TEXT)
    for index, (column, data_type, marker) in enumerate(info['rows']):
        yy = y + 55 + index * 29
        if marker == 'pk':
            draw.polygon((x + 12, yy + 5, x + 19, yy - 2, x + 26, yy + 5, x + 19, yy + 12), fill=PK, outline=TEXT)
        elif marker == 'fk':
            draw.rectangle((x + 12, yy + 1, x + 25, yy + 13), fill=FK, outline=TEXT)
        draw.text((x + 38, yy), f'{column:<24} {data_type}', font=FONT_FIELD_BOLD if marker else FONT_FIELD, fill=TEXT)


image = Image.new('RGB', (W, H), BG)
draw = ImageDraw.Draw(image)
draw.text((55, 30), 'ERD - HỆ THỐNG QUẢN LÝ GIỜ LÀM VIỆC TIÊU CHUẨN', font=FONT_TITLE, fill='#23344d')
draw.text((55, 66), 'Bảng notifications được tô xanh; biểu tượng vàng là khóa chính, xanh dương là khóa ngoại.', font=FONT_NOTE, fill='#5b6470')

# Các quan hệ ở hàng trên dùng đường ngắn, dễ đọc.
relation(draw, 'tenants', 'users', 'right', 'left')
relation(draw, 'users', 'password_reset_tokens', 'right', 'left')
relation(draw, 'academic_years', 'working_hour_norms', 'right', 'left')
relation(draw, 'publication_classifications', 'publication_sources', 'right', 'left')

# ClassificationId của conversion_rules đi theo một làn riêng bên dưới các bảng trung gian.
routed_relation(draw, [
    center('publication_classifications', 'bottom'),
    (315, 760),
    (1250, 760),
    (1250, center('conversion_rules', 'left')[1]),
    center('conversion_rules', 'left'),
])

# userId của declarations đi theo một làn riêng qua khoảng trống giữa các bảng.
routed_relation(draw, [
    center('users', 'bottom'),
    (center('users', 'bottom')[0], 480),
    (1220, 480),
    (1220, 950),
    (center('declarations', 'top')[0], 950),
    center('declarations', 'top'),
])

# declaration_authors nối trực tiếp với declarations; khóa userId tùy chọn được giữ trong bảng.
routed_relation(draw, [
    center('declarations', 'right'),
    (840, 1255),
    (840, center('declaration_authors', 'left')[1]),
    center('declaration_authors', 'left'),
])

# Hai quan hệ của notifications được đưa ra biên phải và biên dưới, không cắt các bảng chính.
GREEN = '#2b8a57'
routed_relation(draw, [
    center('users', 'right'),
    (1050, center('users', 'right')[1]),
    (1050, 430),
    (2860, 430),
    (2860, center('notifications', 'right')[1]),
    center('notifications', 'right'),
], color=GREEN)
routed_relation(draw, [
    (tables['declarations']['xy'][0] + tables['declarations']['w'], 1710),
    (1500, 1710),
    (1500, center('notifications', 'left')[1]),
    center('notifications', 'left'),
], color=GREEN)

for name, info in tables.items():
    draw_table(draw, name, info)

draw.text((55, 2135), 'Quan hệ chính trên sơ đồ: tenants 1-N users; users 1-N declarations/notifications; declarations 1-N declaration_authors/notifications.', font=FONT_NOTE, fill='#5b6470')
draw.text((55, 2163), 'Các FK còn lại: academic_years → working_hour_norms/conversion_rules/declarations; publication_classifications → publication_sources/conversion_rules; publication_sources → declarations.', font=FONT_NOTE, fill='#5b6470')
image.save(OUTPUT, quality=95)
print(OUTPUT)

