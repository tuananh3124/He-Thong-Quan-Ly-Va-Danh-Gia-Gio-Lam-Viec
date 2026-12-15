import bcrypt from 'bcryptjs';
import { PrismaClient } from './generated/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { getEnv } from '@/utils';
import { ACTIVITY_TYPE, ROLE } from '@projectname/shared';

const adapter = new PrismaPg({ connectionString: getEnv('DATABASE_URL') });
const prisma = new PrismaClient({ adapter });

const roundsOfHashing = 10;
const researcherTestEmail = 'anhnt.b22cn032@stu.ptit.edu.vn';

const removeVietnameseAccents = (value: string) => value
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/Đ/g, 'D')
  .replace(/đ/g, 'd')
  .replace(/[^a-zA-Z0-9]/g, '')
  .toLowerCase();

const demoGmail = (name: string) => `${removeVietnameseAccents(name)}@gmail.com`;

const managerEmail = 'taikhoanquanly@gmail.com';
const adminEmail = 'admin@gmail.com';

const spreadsheetStaff = [
  { name: 'Phạm Hồng Tung', email: demoGmail('Phạm Hồng Tung'), academicTitle: 'GVCC hạng 1', degree: 'GS', staffCategory: 'LECTURER' },
  { name: 'Nguyễn Quang Ngọc', email: demoGmail('Nguyễn Quang Ngọc'), academicTitle: 'GVCC hạng 1', degree: 'GS', staffCategory: 'LECTURER' },
  { name: 'Trương Quang Hải', email: demoGmail('Trương Quang Hải'), academicTitle: 'GVCC hạng 1', degree: 'GS', staffCategory: 'LECTURER' },
  { name: 'Nguyễn Thị Việt Thanh', email: demoGmail('Nguyễn Thị Việt Thanh'), academicTitle: 'GVCC hạng 1', degree: 'PGS', staffCategory: 'LECTURER' },
  { name: 'Vũ Kim Chi', email: demoGmail('Vũ Kim Chi'), academicTitle: 'GVC hạng II', degree: 'TS', staffCategory: 'LECTURER' },
  { name: 'Trần Thanh Hà', email: demoGmail('Trần Thanh Hà'), academicTitle: 'GV hạng III', degree: 'TS', staffCategory: 'LECTURER' },
  { name: 'Lê Đình Tân', email: demoGmail('Lê Đình Tân'), academicTitle: 'GV hạng III', degree: 'TS', staffCategory: 'LECTURER' },
  { name: 'Phạm Văn Lợi', email: demoGmail('Phạm Văn Lợi'), academicTitle: 'NVC hạng II', degree: 'PGS', staffCategory: 'RESEARCHER' },
  { name: 'Bùi Văn Tuấn', email: demoGmail('Bùi Văn Tuấn'), academicTitle: 'NVC hạng III', degree: 'TS', staffCategory: 'RESEARCHER' },
  { name: 'Phùng Thị Thanh Lâm', email: demoGmail('Phùng Thị Thanh Lâm'), academicTitle: 'NCV hạng II', degree: 'TS', staffCategory: 'RESEARCHER' },
  { name: 'Nguyễn Thị Huệ', email: demoGmail('Nguyễn Thị Huệ'), academicTitle: 'NCV hạng III', degree: 'TS', staffCategory: 'RESEARCHER' },
  { name: 'Vũ Đường Luân', email: demoGmail('Vũ Đường Luân'), academicTitle: 'NCV hạng III', degree: 'ThS', staffCategory: 'RESEARCHER' },
  { name: 'Tống Văn Lợi', email: demoGmail('Tống Văn Lợi'), academicTitle: 'NCV hạng III', degree: 'ThS', staffCategory: 'RESEARCHER' },
  { name: 'Đặng Ngọc Hà', email: demoGmail('Đặng Ngọc Hà'), academicTitle: 'NCV hạng III', degree: 'ThS', staffCategory: 'RESEARCHER' },
  { name: 'Phạm Th. Thương Thương', email: demoGmail('Phạm Th. Thương Thương'), academicTitle: 'NCV hạng II', degree: 'ThS', staffCategory: 'RESEARCHER' },
  { name: 'Giang Văn Trọng', email: demoGmail('Giang Văn Trọng'), academicTitle: 'NCV hạng III', degree: 'ThS', staffCategory: 'RESEARCHER' },
  { name: 'Nguyễn Đức Minh', email: demoGmail('Nguyễn Đức Minh'), academicTitle: 'NCV hạng III', degree: 'ThS', staffCategory: 'RESEARCHER' },
  { name: 'Nguyễn Quang Anh', email: demoGmail('Nguyễn Quang Anh'), academicTitle: 'NCV hạng III', degree: 'ThS', staffCategory: 'RESEARCHER' },
  { name: 'Trần Thị Lan', email: demoGmail('Trần Thị Lan'), academicTitle: 'NCV hạng III', degree: 'ThS', staffCategory: 'RESEARCHER' },
  { name: 'Nguyễn Dương Liễu', email: demoGmail('Nguyễn Dương Liễu'), academicTitle: 'NCV hạng III', degree: 'ThS', staffCategory: 'RESEARCHER' },
] as const;

async function main() {
  const passwordTest = await bcrypt.hash('Abc123456', roundsOfHashing);

  let tenant = await prisma.tenants.findUnique({
    where: { businessName: 'TEST' },
  });

  if (!tenant) {
    tenant = await prisma.tenants.create({
      data: { businessName: 'TEST' },
    });
  }

  const user = await prisma.users.findFirst({
    where: {
      OR: [
        { email: researcherTestEmail },
        { email: 'nguyentuananh03012004@gmail.com' },
        { email: 'test@test.com' },
      ],
    },
  });

  if (!user) {
    await prisma.users.create({
      data: {
        name: 'Lý Việt Trường',
        email: researcherTestEmail,
        password: passwordTest,
        tenantId: tenant.id,
        role: ROLE.Staff,
        staffCategory: 'LECTURER_RESEARCHER',
        academicTitle: 'Giảng viên kiêm nghiên cứu viên',
        degree: 'TS',
      },
    });
  } else {
    await prisma.users.update({
      where: { id: user.id },
      data: {
        name: 'Lý Việt Trường',
        email: researcherTestEmail,
        password: passwordTest,
        tenantId: tenant.id,
        role: ROLE.Staff,
        staffCategory: 'LECTURER_RESEARCHER',
        academicTitle: 'Giảng viên kiêm nghiên cứu viên',
        degree: 'TS',
      },
    });
  }

  const managerUser = await prisma.users.findFirst({
    where: {
      OR: [
        { email: managerEmail },
        { email: 'manager@test.com' },
        { name: 'Tài khoản Quản lý' },
      ],
    },
  });

  if (!managerUser) {
    await prisma.users.create({
      data: {
        name: 'Tài khoản Quản lý',
        email: managerEmail,
        password: passwordTest,
        tenantId: tenant.id,
        role: ROLE.Manager,
        managementRole: 'Quản lý đơn vị',
      },
    });
  } else {
    await prisma.users.update({
      where: { id: managerUser.id },
      data: {
        name: 'Tài khoản Quản lý',
        email: managerEmail,
        password: passwordTest,
        tenantId: tenant.id,
        role: ROLE.Manager,
        staffCategory: null,
        managementRole: 'Quản lý đơn vị',
      },
    });
  }

  const adminUser = await prisma.users.findFirst({
    where: {
      OR: [
        { email: adminEmail },
        { email: 'admin@admin.com' },
        { name: 'Admin User' },
      ],
    },
  });

  if (!adminUser) {
    await prisma.users.create({
      data: {
        name: 'Admin User',
        email: adminEmail,
        password: passwordTest,
        role: ROLE.Admin,
      },
    });
  }

  for (const staff of spreadsheetStaff) {
    const existingStaff = await prisma.users.findFirst({
      where: { name: staff.name },
    });
    const staffData = {
        name: staff.name,
        email: staff.email,
        password: passwordTest,
        tenantId: tenant.id,
        role: ROLE.Staff,
        staffCategory: staff.staffCategory,
        academicTitle: staff.academicTitle,
        degree: staff.degree,
        department: 'Viện Việt Nam học và Khoa học phát triển',
    };
    if (existingStaff) await prisma.users.update({ where: { id: existingStaff.id }, data: staffData });
    else await prisma.users.create({ data: staffData });
  }

  const academicYear = await prisma.academic_years.upsert({
    where: { name: '2025-2026' },
    update: { isActive: true },
    create: {
      name: '2025-2026',
      startDate: new Date('2025-09-01T00:00:00.000Z'),
      endDate: new Date('2026-08-31T23:59:59.000Z'),
      isActive: true,
    },
  });

  const isi = await prisma.publication_classifications.upsert({
    where: { name: 'ISI/SCIE' },
    update: {},
    create: {
      name: 'ISI/SCIE',
      description: 'Tạp chí thuộc danh mục ISI/SCIE',
    },
  });

  const scopus = await prisma.publication_classifications.upsert({
    where: { name: 'SCOPUS' },
    update: {},
    create: {
      name: 'SCOPUS',
      description: 'Tạp chí thuộc danh mục Scopus',
    },
  });

  const domestic = await prisma.publication_classifications.upsert({
    where: { name: 'TRONG NƯỚC' },
    update: {},
    create: {
      name: 'TRONG NƯỚC',
      description: 'Tạp chí và đặc san khoa học trong nước',
    },
  });

  const internationalConference = await prisma.publication_classifications.upsert({
    where: { name: 'HỘI THẢO QUỐC TẾ' },
    update: {},
    create: {
      name: 'HỘI THẢO QUỐC TẾ',
      description: 'Kỷ yếu hội thảo khoa học quốc tế',
    },
  });

  await prisma.publication_sources.upsert({
    where: { name_classificationId: { name: 'Sample Journal ISI', classificationId: isi.id } },
    update: {},
    create: { name: 'Sample Journal ISI', classificationId: isi.id, quartile: 'Q1' },
  });

  const catalogSources = [
    { name: 'Journal of Ethnobiology and Ethnomedicine', classificationId: scopus.id, quartile: null },
    { name: 'Vietnam Journal of Earth Sciences', classificationId: scopus.id, quartile: 'Q2' },
    { name: 'Biomedical Research and Therapy', classificationId: scopus.id, quartile: 'Q4' },
    { name: 'Journal of Science and Transport Technology', classificationId: scopus.id, quartile: 'Q3' },
    { name: 'Vietnam Journal of Science and Technology', classificationId: scopus.id, quartile: 'Q4' },
    { name: 'CTU Journal of Innovation and Sustainable Development', classificationId: scopus.id, quartile: 'Q4' },
    { name: 'Tạp chí Khoa học Xã hội và Nhân văn', classificationId: domestic.id },
    { name: 'Tạp chí Khoa học xã hội Việt Nam', classificationId: domestic.id },
    { name: 'Tạp chí Nghiên cứu Văn hóa', classificationId: domestic.id },
    { name: 'Đặc san Di sản văn hóa', classificationId: domestic.id },
    {
      name: 'Kỷ yếu hội thảo khoa học quốc tế Ngôn ngữ học và Việt Nam học trong kỷ nguyên mới',
      classificationId: internationalConference.id,
    },
  ];
  for (const source of catalogSources) {
    await prisma.publication_sources.upsert({
      where: { name_classificationId: { name: source.name, classificationId: source.classificationId } },
      update: { quartile: source.quartile },
      create: source,
    });
  }

  await prisma.publication_sources.upsert({
    where: {
      name_classificationId: { name: 'Sample Journal Scopus', classificationId: scopus.id },
    },
    update: { quartile: 'Q2' },
    create: { name: 'Sample Journal Scopus', classificationId: scopus.id, quartile: 'Q2' },
  });

  type RuleSeed = {
    code: string;
    label: string;
    activityType: string;
    unit: string;
    hours: number;
    priority?: number;
    minHours?: number;
    maxHours?: number;
    classificationId?: bigint;
    conditions?: string;
  };

  const rule = (
    code: string,
    label: string,
    activityType: string,
    unit: string,
    hours: number,
    options: Omit<RuleSeed, 'code' | 'label' | 'activityType' | 'unit' | 'hours'> = {},
  ): RuleSeed => ({ code, label, activityType, unit, hours, ...options });

  const rules: RuleSeed[] = [
    rule(
      'TEACHING_LECTURE_LT_40',
      'Giảng lý thuyết dưới 40 sinh viên',
      ACTIVITY_TYPE.TEACHING,
      'tín chỉ',
      1.1,
    ),
    rule(
      'TEACHING_LECTURE_40_80',
      'Giảng lý thuyết từ 40 đến 80 sinh viên',
      ACTIVITY_TYPE.TEACHING,
      'tín chỉ',
      1.5,
      { maxHours: 1.5 },
    ),
    rule(
      'TEACHING_LECTURE_GT_80',
      'Giảng lý thuyết trên 80 sinh viên',
      ACTIVITY_TYPE.TEACHING,
      'tín chỉ',
      1.8,
    ),
    rule('TEACHING_PRACTICAL', 'Giảng thực hành', ACTIVITY_TYPE.TEACHING, 'tín chỉ', 1),
    rule('TEACHING_PRACTICAL_PERIOD', 'Giảng thực hành/thực tế theo tiết', ACTIVITY_TYPE.TEACHING, 'tiết', 1),
    rule('TEACHING_SELF_STUDY_PERIOD', 'Hướng dẫn tự học bắt buộc theo tiết', ACTIVITY_TYPE.TEACHING, 'tiết', 0.3),
    rule(
      'TEACHING_SELF_STUDY',
      'Hướng dẫn tự học bắt buộc',
      ACTIVITY_TYPE.TEACHING,
      'tín chỉ',
      0.3,
    ),
    rule(
      'TEACHING_FIELDWORK_DAY',
      'Hướng dẫn thực tế/thực tập',
      ACTIVITY_TYPE.TEACHING,
      'ngày',
      2.5,
    ),
    rule(
      'TEACHING_BACHELOR_THESIS',
      'Hướng dẫn khóa luận tốt nghiệp',
      ACTIVITY_TYPE.TEACHING,
      'đề tài',
      20,
    ),
    rule(
      'TEACHING_ADVANCED_THESIS',
      'Hướng dẫn khóa luận chất lượng cao/quốc tế',
      ACTIVITY_TYPE.TEACHING,
      'đề tài',
      25,
    ),
    rule(
      'TEACHING_TERM_PAPER',
      'Chấm tiểu luận/bài tập lớn',
      ACTIVITY_TYPE.TEACHING,
      'tín chỉ',
      1.5,
    ),
    rule(
      'TEACHING_EXAM_SUPPORT',
      'Ra đề, coi thi, chấm thi (12% giờ chuẩn)',
      ACTIVITY_TYPE.TEACHING,
      'giờ chuẩn',
      0.12,
      {
        conditions: JSON.stringify({ rate: 0.12, source: 'Phụ lục II' }),
      },
    ),
    rule('POSTGRAD_MASTER_LECTURE', 'Giảng cao học (theo tiết)', ACTIVITY_TYPE.TEACHING, 'tiết', 1.7, {
      minHours: 1.6,
      maxHours: 1.8,
    }),
    rule(
      'POSTGRAD_DOCTORAL_LECTURE',
      'Giảng nghiên cứu sinh',
      ACTIVITY_TYPE.TEACHING,
      'tiết',
      2,
    ),
    rule(
      'POSTGRAD_FOREIGN_LECTURE',
      'Giảng môn chuyên ngành bằng ngoại ngữ',
      ACTIVITY_TYPE.TEACHING,
      'tín chỉ',
      2.5,
      { maxHours: 2.5 },
    ),
    rule(
      'POSTGRAD_MASTER_THESIS',
      'Hướng dẫn luận văn thạc sĩ',
      ACTIVITY_TYPE.TEACHING,
      'luận văn',
      70,
    ),
    rule(
      'POSTGRAD_MASTER_THESIS_ADVANCED',
      'Hướng dẫn luận văn thạc sĩ chất lượng cao/quốc tế',
      ACTIVITY_TYPE.TEACHING,
      'luận văn',
      84,
    ),
    rule(
      'POSTGRAD_DOCTORAL_MAIN_Y1',
      'Hướng dẫn chính luận án tiến sĩ năm 1',
      ACTIVITY_TYPE.TEACHING,
      'luận án',
      35,
    ),
    rule(
      'POSTGRAD_DOCTORAL_MAIN_Y2',
      'Hướng dẫn chính luận án tiến sĩ năm 2',
      ACTIVITY_TYPE.TEACHING,
      'luận án',
      45,
    ),
    rule(
      'POSTGRAD_DOCTORAL_MAIN_Y3',
      'Hướng dẫn chính luận án tiến sĩ năm 3',
      ACTIVITY_TYPE.TEACHING,
      'luận án',
      50,
    ),
    rule(
      'POSTGRAD_DOCTORAL_ASSIST_Y1',
      'Hướng dẫn phụ luận án tiến sĩ năm 1',
      ACTIVITY_TYPE.TEACHING,
      'luận án',
      15,
    ),
    rule(
      'POSTGRAD_DOCTORAL_ASSIST_Y2',
      'Hướng dẫn phụ luận án tiến sĩ năm 2',
      ACTIVITY_TYPE.TEACHING,
      'luận án',
      25,
    ),
    rule(
      'POSTGRAD_DOCTORAL_ASSIST_Y3',
      'Hướng dẫn phụ luận án tiến sĩ năm 3',
      ACTIVITY_TYPE.TEACHING,
      'luận án',
      30,
    ),
    rule(
      'POSTGRAD_DOCTORAL_CO_Y1',
      'Đồng hướng dẫn luận án tiến sĩ năm 1',
      ACTIVITY_TYPE.TEACHING,
      'luận án',
      25,
    ),
    rule(
      'POSTGRAD_DOCTORAL_CO_Y2',
      'Đồng hướng dẫn luận án tiến sĩ năm 2',
      ACTIVITY_TYPE.TEACHING,
      'luận án',
      25,
    ),
    rule(
      'POSTGRAD_DOCTORAL_CO_Y3',
      'Đồng hướng dẫn luận án tiến sĩ năm 3/năm bảo vệ',
      ACTIVITY_TYPE.TEACHING,
      'luận án',
      25,
    ),
    rule(
      'POSTGRAD_TERM_PAPER',
      'Chấm tiểu luận sau đại học',
      ACTIVITY_TYPE.TEACHING,
      'tín chỉ',
      1.5,
    ),
    rule(
      'POSTGRAD_DOCTORAL_SPECIALTY',
      'Giảng chuyên đề tiến sĩ',
      ACTIVITY_TYPE.TEACHING,
      'tín chỉ',
      2,
    ),

    ...(['Q1', 'Q2', 'Q3', 'Q4'] as const).map((quartile) =>
      rule(
        `RESEARCH_ARTICLE_WOS_SCOPUS_${quartile}`,
        `Bài báo WoS/Scopus ${quartile}`,
        ACTIVITY_TYPE.RESEARCH,
        'bài báo',
        { Q1: 1200, Q2: 1100, Q3: 900, Q4: 800 }[quartile],
        { maxHours: { Q1: 1200, Q2: 1100, Q3: 900, Q4: 800 }[quartile], priority: 30 },
      ),
    ),
    rule(
      'RESEARCH_ARTICLE_FOREIGN_OTHER',
      'Bài báo quốc tế ngoài WoS/Scopus tại tạp chí uy tín',
      ACTIVITY_TYPE.RESEARCH,
      'bài báo',
      650,
      { maxHours: 650 },
    ),
    rule(
      'RESEARCH_ARTICLE_INTERNATIONAL_ISSN',
      'Bài báo quốc tế khác có mã ISSN',
      ACTIVITY_TYPE.RESEARCH,
      'bài báo',
      700,
      { maxHours: 700 },
    ),
    rule(
      'RESEARCH_ARTICLE_VNU_SCOPUS_SECTION',
      'Chuyên san tạp chí ĐHQGHN đạt chuẩn Scopus',
      ACTIVITY_TYPE.RESEARCH,
      'bài báo',
      500,
      { maxHours: 500 },
    ),
    rule(
      'RESEARCH_ARTICLE_DOMESTIC_05',
      'Bài báo trong nước tối đa 0,5 điểm',
      ACTIVITY_TYPE.RESEARCH,
      'bài báo',
      300,
      { maxHours: 300 },
    ),
    rule(
      'RESEARCH_ARTICLE_DOMESTIC_075',
      'Bài báo trong nước tối đa 0,75 điểm',
      ACTIVITY_TYPE.RESEARCH,
      'bài báo',
      450,
      { maxHours: 450 },
    ),
    rule(
      'RESEARCH_ARTICLE_DOMESTIC_1',
      'Bài báo trong nước tối đa 1 điểm',
      ACTIVITY_TYPE.RESEARCH,
      'bài báo',
      600,
      { maxHours: 600 },
    ),
    rule(
      'RESEARCH_CONFERENCE_ISI_SCOPUS',
      'Kỷ yếu hội nghị quốc tế ISI/Scopus (tối đa 900 giờ)',
      ACTIVITY_TYPE.RESEARCH,
      'bài',
      900,
      { maxHours: 900 },
    ),
    rule(
      'RESEARCH_CONFERENCE_INTERNATIONAL_REVIEWED',
      'Kỷ yếu hội nghị quốc tế có phản biện',
      ACTIVITY_TYPE.RESEARCH,
      'bài',
      500,
      { maxHours: 500 },
    ),
    rule(
      'RESEARCH_CONFERENCE_NATIONAL_ISBN',
      'Kỷ yếu hội nghị trong nước có ISBN và phản biện',
      ACTIVITY_TYPE.RESEARCH,
      'bài',
      400,
      { maxHours: 400 },
    ),
    rule(
      'RESEARCH_BOOK_DOMESTIC_MONOGRAPH',
      'Sách chuyên khảo trong nước (tối đa 1.800 giờ)',
      ACTIVITY_TYPE.RESEARCH,
      'sách',
      1800,
      { maxHours: 1800 },
    ),
    rule(
      'RESEARCH_BOOK_DOMESTIC_TEXTBOOK',
      'Giáo trình/tài liệu giảng dạy trong nước (tối đa 1.200 giờ)',
      ACTIVITY_TYPE.RESEARCH,
      'sách',
      1200,
      { maxHours: 1200 },
    ),
    rule(
      'RESEARCH_BOOK_DOMESTIC_REFERENCE',
      'Sách tham khảo trong nước (tối đa 900 giờ)',
      ACTIVITY_TYPE.RESEARCH,
      'sách',
      900,
      { maxHours: 900 },
    ),
    rule(
      'RESEARCH_BOOK_FOREIGN_MONOGRAPH',
      'Sách chuyên khảo quốc tế (tối đa 2.700 giờ)',
      ACTIVITY_TYPE.RESEARCH,
      'sách',
      2700,
      { maxHours: 2700 },
    ),
    rule(
      'RESEARCH_BOOK_FOREIGN_REFERENCE',
      'Sách tham khảo quốc tế (tối đa 1.800 giờ)',
      ACTIVITY_TYPE.RESEARCH,
      'sách',
      1800,
      { maxHours: 1800 },
    ),
    rule(
      'RESEARCH_BOOK_FOREIGN_CHAPTER',
      'Chương sách chuyên khảo quốc tế (tối đa 1.200 giờ)',
      ACTIVITY_TYPE.RESEARCH,
      'chương sách',
      1200,
      { maxHours: 1200 },
    ),
    rule(
      'RESEARCH_PATENT_INTERNATIONAL',
      'Bằng độc quyền sáng chế quốc tế (tối đa 3.000 giờ)',
      ACTIVITY_TYPE.RESEARCH,
      'sản phẩm',
      3000,
      { maxHours: 3000 },
    ),
    rule(
      'RESEARCH_PATENT_VIETNAM',
      'Bằng độc quyền sáng chế Việt Nam (tối đa 1.200 giờ)',
      ACTIVITY_TYPE.RESEARCH,
      'sản phẩm',
      1200,
      { maxHours: 1200 },
    ),
    rule(
      'RESEARCH_UTILITY_OR_AWARD',
      'Giải pháp hữu ích/giải thưởng quốc gia, quốc tế (tối đa 600 giờ)',
      ACTIVITY_TYPE.RESEARCH,
      'sản phẩm',
      600,
      { maxHours: 600 },
    ),
    rule(
      'RESEARCH_PROJECT_STATE_LEAD',
      'Đề tài cấp Nhà nước - chủ nhiệm',
      ACTIVITY_TYPE.RESEARCH,
      'đề tài',
      500,
    ),
    rule(
      'RESEARCH_PROJECT_STATE_SECRETARY',
      'Đề tài cấp Nhà nước - thư ký khoa học',
      ACTIVITY_TYPE.RESEARCH,
      'đề tài',
      250,
    ),
    rule(
      'RESEARCH_PROJECT_STATE_MEMBER',
      'Đề tài cấp Nhà nước - thành viên',
      ACTIVITY_TYPE.RESEARCH,
      'đề tài',
      250,
    ),
    rule(
      'RESEARCH_PROJECT_MINISTRY_LEAD',
      'Đề tài cấp Bộ/ĐHQGHN - chủ nhiệm',
      ACTIVITY_TYPE.RESEARCH,
      'đề tài',
      300,
    ),
    rule(
      'RESEARCH_PROJECT_MINISTRY_SECRETARY',
      'Đề tài cấp Bộ/ĐHQGHN - thư ký khoa học',
      ACTIVITY_TYPE.RESEARCH,
      'đề tài',
      100,
    ),
    rule(
      'RESEARCH_PROJECT_MINISTRY_MEMBER',
      'Đề tài cấp Bộ/ĐHQGHN - thành viên',
      ACTIVITY_TYPE.RESEARCH,
      'đề tài',
      100,
    ),
    rule(
      'RESEARCH_PROJECT_INSTITUTE_LEAD',
      'Đề tài cấp Viện - chủ nhiệm',
      ACTIVITY_TYPE.RESEARCH,
      'đề tài',
      150,
    ),
    rule(
      'RESEARCH_SEMINAR_REPORT',
      'Báo cáo hội thảo/hội nghị',
      ACTIVITY_TYPE.RESEARCH,
      'báo cáo',
      50,
    ),
    rule(
      'RESEARCH_SEMINAR_ATTENDANCE',
      'Tham dự hội thảo/hội nghị (tối đa 150 giờ/năm)',
      ACTIVITY_TYPE.RESEARCH,
      'buổi',
      5,
      {
        maxHours: 150,
        conditions: JSON.stringify({ maxTotalHours: 150, capGroup: 'RESEARCH_SEMINAR_ATTENDANCE' }),
      },
    ),
    rule(
      'RESEARCH_COUNCIL_INSTITUTE_CHAIR',
      'Hội đồng cấp Viện - chủ tịch',
      ACTIVITY_TYPE.RESEARCH,
      'hội đồng',
      7,
      { conditions: JSON.stringify({ maxTotalHours: 150, capGroup: 'RESEARCH_COUNCIL' }) },
    ),
    rule(
      'RESEARCH_COUNCIL_INSTITUTE_SECRETARY_REVIEWER',
      'Hội đồng cấp Viện - thư ký/phản biện',
      ACTIVITY_TYPE.RESEARCH,
      'hội đồng',
      5,
      { conditions: JSON.stringify({ maxTotalHours: 150, capGroup: 'RESEARCH_COUNCIL' }) },
    ),
    rule(
      'RESEARCH_COUNCIL_INSTITUTE_MEMBER',
      'Hội đồng cấp Viện - thành viên',
      ACTIVITY_TYPE.RESEARCH,
      'hội đồng',
      3,
      { conditions: JSON.stringify({ maxTotalHours: 150, capGroup: 'RESEARCH_COUNCIL' }) },
    ),
    rule(
      'RESEARCH_COUNCIL_MINISTRY_CHAIR',
      'Hội đồng cấp Bộ - chủ tịch',
      ACTIVITY_TYPE.RESEARCH,
      'hội đồng',
      10,
      { conditions: JSON.stringify({ maxTotalHours: 150, capGroup: 'RESEARCH_COUNCIL' }) },
    ),
    rule(
      'RESEARCH_COUNCIL_MINISTRY_SECRETARY_REVIEWER',
      'Hội đồng cấp Bộ - thư ký/phản biện',
      ACTIVITY_TYPE.RESEARCH,
      'hội đồng',
      7,
      { conditions: JSON.stringify({ maxTotalHours: 150, capGroup: 'RESEARCH_COUNCIL' }) },
    ),
    rule(
      'RESEARCH_COUNCIL_MINISTRY_MEMBER',
      'Hội đồng cấp Bộ - thành viên',
      ACTIVITY_TYPE.RESEARCH,
      'hội đồng',
      5,
      { conditions: JSON.stringify({ maxTotalHours: 150, capGroup: 'RESEARCH_COUNCIL' }) },
    ),
    rule(
      'RESEARCH_COUNCIL_NATIONAL_CHAIR',
      'Hội đồng cấp Nhà nước - chủ tịch',
      ACTIVITY_TYPE.RESEARCH,
      'hội đồng',
      15,
      { conditions: JSON.stringify({ maxTotalHours: 150, capGroup: 'RESEARCH_COUNCIL' }) },
    ),
    rule(
      'RESEARCH_COUNCIL_NATIONAL_SECRETARY_REVIEWER',
      'Hội đồng cấp Nhà nước - thư ký/phản biện',
      ACTIVITY_TYPE.RESEARCH,
      'hội đồng',
      10,
      { conditions: JSON.stringify({ maxTotalHours: 150, capGroup: 'RESEARCH_COUNCIL' }) },
    ),
    rule(
      'RESEARCH_COUNCIL_NATIONAL_MEMBER',
      'Hội đồng cấp Nhà nước - thành viên',
      ACTIVITY_TYPE.RESEARCH,
      'hội đồng',
      7,
      { conditions: JSON.stringify({ maxTotalHours: 150, capGroup: 'RESEARCH_COUNCIL' }) },
    ),
    rule(
      'RESEARCH_COUNCIL_TECHNICAL_CHAIR',
      'Hội đồng nghiệm thu kỹ thuật - chủ tịch',
      ACTIVITY_TYPE.RESEARCH,
      'hội đồng',
      7,
      { conditions: JSON.stringify({ maxTotalHours: 150, capGroup: 'RESEARCH_COUNCIL' }) },
    ),
    rule(
      'RESEARCH_COUNCIL_TECHNICAL_SECRETARY_REVIEWER',
      'Hội đồng nghiệm thu kỹ thuật - thư ký/phản biện',
      ACTIVITY_TYPE.RESEARCH,
      'hội đồng',
      5,
      { conditions: JSON.stringify({ maxTotalHours: 150, capGroup: 'RESEARCH_COUNCIL' }) },
    ),
    rule(
      'RESEARCH_COUNCIL_TECHNICAL_MEMBER',
      'Hội đồng nghiệm thu kỹ thuật - thành viên',
      ACTIVITY_TYPE.RESEARCH,
      'hội đồng',
      3,
      { conditions: JSON.stringify({ maxTotalHours: 150, capGroup: 'RESEARCH_COUNCIL' }) },
    ),

    rule(
      'TRANSFER_FUNDED_MIN',
      'Chuyển giao được cấp kinh phí',
      ACTIVITY_TYPE.KNOWLEDGE_TRANSFER,
      'nhiệm vụ/sản phẩm',
      100,
      {
        priority: 10,
        conditions: JSON.stringify({ minimumHours: 100, note: 'Mức cụ thể do đơn vị quy định' }),
      },
    ),
    rule(
      'TRANSFER_UNIVERSITY_INSTITUTE_BUSINESS',
      'Hợp tác ĐH - Viện - Doanh nghiệp có giao nhiệm vụ',
      ACTIVITY_TYPE.KNOWLEDGE_TRANSFER,
      'nhiệm vụ',
      100,
      {
        priority: 10,
        conditions: JSON.stringify({ minimumHours: 100, note: 'Mức cụ thể do đơn vị quy định' }),
      },
    ),
    rule(
      'OTHER_APPROVED_HOUR',
      'Hoạt động khác được đơn vị phê duyệt',
      ACTIVITY_TYPE.OTHER,
      'giờ được phê duyệt',
      1,
      {
        conditions: JSON.stringify({ maxTotalHours: 150, capGroup: 'OTHER_APPROVED_HOUR' }),
      },
    ),
  ];

  // Không tạo một rule ISI/Scopus chung: 1.1 của quy định mới bắt buộc phải
  // xác định Q1/Q2/Q3/Q4 trước khi tính giờ.
  await prisma.conversion_rules.updateMany({
    where: { activityType: ACTIVITY_TYPE.KNOWLEDGE_TRANSFER, academicYearId: academicYear.id },
    data: {
      code: 'TRANSFER_FUNDED_MIN',
      label: 'Chuyển giao được cấp kinh phí',
      unit: 'nhiệm vụ/sản phẩm',
      hours: 100,
      priority: 10,
    },
  });

  for (const item of rules) {
    const existing = await prisma.conversion_rules.findFirst({
      where: {
        code: item.code,
        activityType: item.activityType,
        academicYearId: academicYear.id,
        classificationId: item.classificationId ?? null,
      },
    });
    const data = {
      code: item.code,
      label: item.label,
      activityType: item.activityType,
      unit: item.unit,
      minHours: item.minHours,
      maxHours: item.maxHours,
      classificationId: item.classificationId,
      academicYearId: academicYear.id,
      hours: item.hours,
      priority: item.priority ?? 0,
      conditions: item.conditions,
    };
    if (existing) await prisma.conversion_rules.update({ where: { id: existing.id }, data });
    else await prisma.conversion_rules.create({ data });
  }

  // Bộ quy tắc theo hai dự thảo ngày 16/10/2026, áp dụng cho năm học 2026-2027.
  // Giữ lại bộ 2025-2026 để không làm thay đổi các bản kê khai lịch sử.
  const policyAcademicYear = await prisma.academic_years.upsert({
    where: { name: '2026-2027' },
    update: { isActive: true },
    create: {
      name: '2026-2027',
      startDate: new Date('2026-09-01T00:00:00.000Z'),
      endDate: new Date('2027-08-31T23:59:59.000Z'),
      isActive: true,
    },
  });

  await prisma.academic_years.updateMany({
    where: { id: { not: policyAcademicYear.id } },
    data: { isActive: false },
  });

  const policyNorms = [
    // Nghiên cứu viên: tổng 1.920 giờ hành chính/năm.
    { academicTitle: 'NCV hạng III', degree: 'ThS', teachingHoursNorm: 90, researchHoursNorm: 900, totalHoursNorm: 1920 },
    { academicTitle: 'NCV hạng III', degree: 'TS', teachingHoursNorm: 300, researchHoursNorm: 1000, totalHoursNorm: 1920 },
    { academicTitle: 'NCV hạng II', degree: 'TS', teachingHoursNorm: 330, researchHoursNorm: 1100, totalHoursNorm: 1920 },
    { academicTitle: 'NVC hạng III', degree: 'TS', teachingHoursNorm: 300, researchHoursNorm: 1000, totalHoursNorm: 1920 },
    { academicTitle: 'NVC hạng II', degree: 'PGS', teachingHoursNorm: 330, researchHoursNorm: 1100, totalHoursNorm: 1920 },
    { academicTitle: 'NC hạng I', degree: 'TS', teachingHoursNorm: 360, researchHoursNorm: 1200, totalHoursNorm: 1920 },
    // Giảng viên: tổng 1.760 giờ hành chính/năm học.
    { academicTitle: 'GV hạng III', degree: 'ThS', teachingHoursNorm: 810, researchHoursNorm: 800, totalHoursNorm: 1760 },
    { academicTitle: 'GV hạng III', degree: 'TS', teachingHoursNorm: 810, researchHoursNorm: 850, totalHoursNorm: 1760 },
    { academicTitle: 'GVC hạng II', degree: 'ThS', teachingHoursNorm: 810, researchHoursNorm: 850, totalHoursNorm: 1760 },
    { academicTitle: 'GVC hạng II', degree: 'TS', teachingHoursNorm: 810, researchHoursNorm: 850, totalHoursNorm: 1760 },
    { academicTitle: 'GVCC hạng 1', degree: 'TS', teachingHoursNorm: 810, researchHoursNorm: 900, totalHoursNorm: 1760 },
    { academicTitle: 'GVCC hạng 1', degree: 'PGS', teachingHoursNorm: 810, researchHoursNorm: 900, totalHoursNorm: 1760 },
    { academicTitle: 'GVCC hạng 1', degree: 'GS', teachingHoursNorm: 810, researchHoursNorm: 900, totalHoursNorm: 1760 },
    // Tài khoản có đồng thời hai nhóm vai trò dùng định mức giảng viên làm tổng nền.
    { academicTitle: 'Giảng viên kiêm nghiên cứu viên', degree: 'TS', teachingHoursNorm: 810, researchHoursNorm: 850, totalHoursNorm: 1760 },
  ];

  for (const norm of policyNorms) {
    const existing = await prisma.working_hour_norms.findFirst({
      where: { academicYearId: policyAcademicYear.id, academicTitle: norm.academicTitle, degree: norm.degree },
    });
    if (existing) {
      await prisma.working_hour_norms.update({ where: { id: existing.id }, data: norm });
    } else {
      await prisma.working_hour_norms.create({ data: { ...norm, academicYearId: policyAcademicYear.id } });
    }
  }

  const policyRules: RuleSeed[] = [
    // Hai dự thảo dẫn chi tiết quy đổi giờ dạy về Quy chế chi tiêu nội bộ;
    // giữ các mã hoạt động giảng dạy hiện hành để file phân công vẫn tính được
    // trong năm học mới, đồng thời ghi rõ nguồn cần đối chiếu khi quản trị viên
    // cập nhật Quy chế chi tiêu nội bộ chính thức.
    ...rules
      .filter((item) => item.activityType === ACTIVITY_TYPE.TEACHING)
      .map((item) => ({
        ...item,
        conditions: item.conditions ?? JSON.stringify({ source: 'Quy chế chi tiêu nội bộ/Phụ lục hướng dẫn giảng dạy' }),
      })),
    ...(['Q1', 'Q2', 'Q3', 'Q4'] as const).map((quartile) =>
      rule(
        `RESEARCH_ARTICLE_WOS_SCOPUS_${quartile}`,
        `Bài báo tạp chí WoS/Scopus ${quartile}`,
        ACTIVITY_TYPE.RESEARCH,
        'bài báo',
        { Q1: 1200, Q2: 1100, Q3: 900, Q4: 800 }[quartile],
        { maxHours: { Q1: 1200, Q2: 1100, Q3: 900, Q4: 800 }[quartile], priority: 30, conditions: JSON.stringify({ referenceItem: '1.1', quartile }) },
      ),
    ),
    rule('RESEARCH_ARTICLE_FOREIGN_OTHER', 'Tạp chí quốc tế uy tín ngoài WoS/Scopus', ACTIVITY_TYPE.RESEARCH, 'bài báo', 650, { maxHours: 650, conditions: JSON.stringify({ referenceItem: '1.2' }) }),
    rule('RESEARCH_ARTICLE_INTERNATIONAL_ISSN', 'Tạp chí quốc tế có ISSN khác', ACTIVITY_TYPE.RESEARCH, 'bài báo', 700, { maxHours: 700, conditions: JSON.stringify({ referenceItem: '1.3', requiresIssn: true }) }),
    rule('RESEARCH_ARTICLE_VNU_SCOPUS_SECTION', 'Chuyên san tạp chí ĐHQGHN đạt chuẩn Scopus', ACTIVITY_TYPE.RESEARCH, 'bài báo', 500, { maxHours: 500, conditions: JSON.stringify({ referenceItem: '1.4' }) }),
    rule('RESEARCH_ARTICLE_DOMESTIC_05', 'Tạp chí trong nước tối đa 0,5 điểm', ACTIVITY_TYPE.RESEARCH, 'bài báo', 300, { maxHours: 300, conditions: JSON.stringify({ referenceItem: '1.5', scoreCap: 0.5 }) }),
    rule('RESEARCH_ARTICLE_DOMESTIC_075', 'Tạp chí trong nước tối đa 0,75 điểm', ACTIVITY_TYPE.RESEARCH, 'bài báo', 450, { maxHours: 450, conditions: JSON.stringify({ referenceItem: '1.5', scoreCap: 0.75 }) }),
    rule('RESEARCH_ARTICLE_DOMESTIC_1', 'Tạp chí trong nước tối đa 1 điểm', ACTIVITY_TYPE.RESEARCH, 'bài báo', 600, { maxHours: 600, conditions: JSON.stringify({ referenceItem: '1.5', scoreCap: 1 }) }),

    rule('RESEARCH_CONFERENCE_ISI_SCOPUS', 'Báo cáo toàn văn hội nghị quốc tế WoS/Scopus hoặc được tổ chức quốc tế uy tín bảo trợ', ACTIVITY_TYPE.RESEARCH, 'báo cáo', 900, { maxHours: 900, conditions: JSON.stringify({ referenceItem: '2.1' }) }),
    rule('RESEARCH_CONFERENCE_INTERNATIONAL_REVIEWED', 'Báo cáo hội nghị quốc tế bằng tiếng nước ngoài, có phản biện và ISBN', ACTIVITY_TYPE.RESEARCH, 'báo cáo', 500, { maxHours: 500, conditions: JSON.stringify({ referenceItem: '2.2', language: 'foreign', reviewed: true, isbn: true }) }),
    rule('RESEARCH_CONFERENCE_INTERNATIONAL_VIETNAMESE_ISBN', 'Báo cáo hội thảo quốc tế bằng tiếng Việt, có phản biện và ISBN', ACTIVITY_TYPE.RESEARCH, 'báo cáo', 400, { maxHours: 400, conditions: JSON.stringify({ referenceItem: '2.3', language: 'vi', reviewed: true, isbn: true }) }),
    rule('RESEARCH_CONFERENCE_PRESENTATION_50', 'Báo cáo trình bày tại hội thảo từ 50 người tham dự', ACTIVITY_TYPE.RESEARCH, 'báo cáo', 250, { maxHours: 250, conditions: JSON.stringify({ referenceItem: '2.4', minimumAttendees: 50 }) }),
    rule('RESEARCH_CONFERENCE_DOMESTIC_INTERNAL_PROCEEDINGS', 'Báo cáo hội thảo trong nước từ 50 người, kỷ yếu nội bộ', ACTIVITY_TYPE.RESEARCH, 'báo cáo', 40, { maxHours: 40, conditions: JSON.stringify({ referenceItem: '2.5', minimumAttendees: 50, proceedings: 'internal' }) }),
    rule('RESEARCH_CONFERENCE_DOMESTIC_PUBLISHED_PROCEEDINGS', 'Báo cáo hội thảo trong nước từ 50 người, kỷ yếu xuất bản', ACTIVITY_TYPE.RESEARCH, 'báo cáo', 70, { maxHours: 70, conditions: JSON.stringify({ referenceItem: '2.5', minimumAttendees: 50, proceedings: 'published' }) }),

    // Dự thảo chưa ghi số giờ cho sách chuyên khảo trong nước; không tự áp số cũ.
    rule('RESEARCH_BOOK_DOMESTIC_MONOGRAPH', 'Sách chuyên khảo trong nước - chờ Hội đồng xác nhận định mức', ACTIVITY_TYPE.RESEARCH, 'sách', 0, { conditions: JSON.stringify({ referenceItem: '3.1.a', requiresManualApproval: true, note: 'Dự thảo chưa nêu số giờ quy đổi' }) }),
    rule('RESEARCH_BOOK_DOMESTIC_REFERENCE', 'Sách tham khảo trong nước', ACTIVITY_TYPE.RESEARCH, 'sách', 700, { maxHours: 700, conditions: JSON.stringify({ referenceItem: '3.1.b' }) }),
    rule('RESEARCH_BOOK_FOREIGN_MONOGRAPH_A', 'Sách chuyên khảo nước ngoài - nhóm A', ACTIVITY_TYPE.RESEARCH, 'sách', 2700, { maxHours: 2700, conditions: JSON.stringify({ referenceItem: '3.2.a', group: 'A' }) }),
    rule('RESEARCH_BOOK_FOREIGN_MONOGRAPH_B', 'Sách chuyên khảo nước ngoài - nhóm B', ACTIVITY_TYPE.RESEARCH, 'sách', 2400, { maxHours: 2400, conditions: JSON.stringify({ referenceItem: '3.2.a', group: 'B' }) }),
    rule('RESEARCH_BOOK_FOREIGN_MONOGRAPH_C', 'Sách chuyên khảo nước ngoài - nhóm C', ACTIVITY_TYPE.RESEARCH, 'sách', 2100, { maxHours: 2100, conditions: JSON.stringify({ referenceItem: '3.2.a', group: 'C' }) }),
    rule('RESEARCH_BOOK_FOREIGN_REFERENCE', 'Sách tham khảo bằng tiếng nước ngoài', ACTIVITY_TYPE.RESEARCH, 'sách', 1800, { maxHours: 1800, conditions: JSON.stringify({ referenceItem: '3.2.b' }) }),
    rule('RESEARCH_BOOK_FOREIGN_CHAPTER_A', 'Chương sách chuyên khảo nước ngoài - nhóm A', ACTIVITY_TYPE.RESEARCH, 'chương sách', 1200, { maxHours: 1200, conditions: JSON.stringify({ referenceItem: '3.2.c', group: 'A' }) }),
    rule('RESEARCH_BOOK_FOREIGN_CHAPTER_B', 'Chương sách chuyên khảo nước ngoài - nhóm B', ACTIVITY_TYPE.RESEARCH, 'chương sách', 1100, { maxHours: 1100, conditions: JSON.stringify({ referenceItem: '3.2.c', group: 'B' }) }),
    rule('RESEARCH_BOOK_FOREIGN_CHAPTER_C', 'Chương sách chuyên khảo nước ngoài - nhóm C', ACTIVITY_TYPE.RESEARCH, 'chương sách', 900, { maxHours: 900, conditions: JSON.stringify({ referenceItem: '3.2.c', group: 'C' }) }),
    rule('RESEARCH_BOOK_FOREIGN_CHAPTER', 'Chương sách chuyên khảo nước ngoài', ACTIVITY_TYPE.RESEARCH, 'chương sách', 800, { maxHours: 800, conditions: JSON.stringify({ referenceItem: '3.2.d' }) }),

    rule('RESEARCH_AWARD_NATIONAL', 'Giải thưởng cấp quốc gia', ACTIVITY_TYPE.RESEARCH, 'giải thưởng', 600, { maxHours: 600, conditions: JSON.stringify({ referenceItem: '4.1' }) }),
    rule('RESEARCH_AWARD_INTERNATIONAL', 'Giải thưởng cấp quốc tế', ACTIVITY_TYPE.RESEARCH, 'giải thưởng', 750, { maxHours: 750, conditions: JSON.stringify({ referenceItem: '4.2' }) }),
    rule('RESEARCH_KNOWLEDGE_TRANSFER_PRODUCT', 'Sản phẩm chuyển giao tri thức', ACTIVITY_TYPE.RESEARCH, 'sản phẩm', 600, { maxHours: 600, conditions: JSON.stringify({ referenceItem: '5' }) }),

    ...([
      ['INTERNATIONAL', 'Đề tài, dự án quốc tế', 1200, 600, 300, 300, '1.1'],
      ['STATE', 'Đề tài, dự án cấp Nhà nước hoặc tương đương', 1000, 500, 250, 250, '1.2'],
      ['MINISTRY', 'Đề tài, dự án cấp Bộ/ĐHQGHN/cấp tỉnh', 800, 400, 200, 200, '1.3'],
      ['INSTITUTE', 'Đề tài, dự án cấp Viện hoặc tương đương', 300, 150, 75, 75, '1.4'],
    ] as const).flatMap(([key, label, total, lead, secretary, member, referenceItem]) => [
      rule(`RESEARCH_PROJECT_${key}_LEAD`, `${label} - chủ nhiệm`, ACTIVITY_TYPE.RESEARCH, 'đề tài/năm', lead, { conditions: JSON.stringify({ referenceItem: `TABLE_2.${referenceItem}`, allocationRole: 'LEAD', totalHours: total }) }),
      rule(`RESEARCH_PROJECT_${key}_SECRETARY`, `${label} - thư ký khoa học`, ACTIVITY_TYPE.RESEARCH, 'đề tài/năm', secretary, { conditions: JSON.stringify({ referenceItem: `TABLE_2.${referenceItem}`, allocationRole: 'SECRETARY', totalHours: total }) }),
      rule(`RESEARCH_PROJECT_${key}_MEMBER`, `${label} - thành viên`, ACTIVITY_TYPE.RESEARCH, 'đề tài/năm', member, { conditions: JSON.stringify({ referenceItem: `TABLE_2.${referenceItem}`, allocationRole: 'MEMBER', totalHours: total }) }),
    ]),

    ...([
      ['2000_PLUS', 'Từ 2.000 triệu đồng trở lên', 1500, 800, 350, 350, '2.1'],
      ['1000_TO_2000', 'Từ 1.000 đến dưới 2.000 triệu đồng', 1000, 600, 200, 200, '2.2'],
      ['500_TO_1000', 'Từ 500 đến dưới 1.000 triệu đồng', 800, 500, 150, 150, '2.3'],
      ['100_TO_500', 'Từ 100 đến dưới 500 triệu đồng', 700, 400, 150, 150, '2.4'],
      ['UNDER_100', 'Dưới 100 triệu đồng', 200, 100, 50, 50, '2.5'],
    ] as const).flatMap(([key, label, total, lead, secretary, member, referenceItem]) => [
      rule(`RESEARCH_TRANSFER_${key}_LEAD`, `Hợp tác/chuyển giao ${label} - chủ trì`, ACTIVITY_TYPE.RESEARCH, 'hợp đồng/năm', lead, { conditions: JSON.stringify({ referenceItem: `TABLE_2.${referenceItem}`, allocationRole: 'LEAD', totalHours: total }) }),
      rule(`RESEARCH_TRANSFER_${key}_SECRETARY`, `Hợp tác/chuyển giao ${label} - thư ký khoa học`, ACTIVITY_TYPE.RESEARCH, 'hợp đồng/năm', secretary, { conditions: JSON.stringify({ referenceItem: `TABLE_2.${referenceItem}`, allocationRole: 'SECRETARY', totalHours: total }) }),
      rule(`RESEARCH_TRANSFER_${key}_MEMBER`, `Hợp tác/chuyển giao ${label} - thành viên`, ACTIVITY_TYPE.RESEARCH, 'hợp đồng/năm', member, { conditions: JSON.stringify({ referenceItem: `TABLE_2.${referenceItem}`, allocationRole: 'MEMBER', totalHours: total }) }),
    ]),
  ];

  for (const item of policyRules) {
    const existing = await prisma.conversion_rules.findFirst({
      where: {
        code: item.code,
        activityType: item.activityType,
        academicYearId: policyAcademicYear.id,
        classificationId: item.classificationId ?? null,
      },
    });
    const data = {
      code: item.code,
      label: item.label,
      activityType: item.activityType,
      unit: item.unit,
      minHours: item.minHours,
      maxHours: item.maxHours,
      classificationId: item.classificationId,
      academicYearId: policyAcademicYear.id,
      hours: item.hours,
      priority: item.priority ?? 0,
      conditions: item.conditions,
    };
    if (existing) await prisma.conversion_rules.update({ where: { id: existing.id }, data });
    else await prisma.conversion_rules.create({ data });
  }

  const allocationRules = [
    { roleType: 'MAIN_AUTHOR', percentage: 60, description: 'Nhóm tác giả chính/tác giả liên hệ' },
    { roleType: 'CO_AUTHOR', percentage: 40, description: 'Nhóm đồng tác giả, chia đều phần 40%' },
    { roleType: 'AUTHOR', percentage: 100, description: 'Tác giả sách' },
    { roleType: 'EDITOR', percentage: 50, description: 'Chủ biên/đồng chủ biên' },
    { roleType: 'CO_EDITOR', percentage: 50, description: 'Nhóm đồng chủ biên, chia đều phần 50%' },
  ];

  for (const allocationRule of allocationRules) {
    const exists = await prisma.author_allocation_rules.findFirst({
      where: { roleType: allocationRule.roleType },
    });
    if (exists) await prisma.author_allocation_rules.update({ where: { id: exists.id }, data: allocationRule });
    else await prisma.author_allocation_rules.create({ data: allocationRule });
  }

  console.log('Successfully init');
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });
