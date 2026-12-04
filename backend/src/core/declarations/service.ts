import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { access, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import axios from 'axios';
import {
  ACTIVITY_TYPE,
  DECLARATION_STATUS,
  ROLE,
  ROLE_TYPE,
  STAFF_CATEGORY,
} from '@projectname/shared';
import { PrismaService } from '@/common';
import { CreateDeclarationDto } from './dto/create';
import { DeclarationFeedbackDto } from './dto/feedback';
import { ManagerAdjustDeclarationDto } from './dto/manager-adjust';
import { ReviewDeclarationDto } from './dto/review';
import { DeclarationRuleEngineService } from './rule-engine.service';
import { getEnv } from '@/utils';

const parseId = (value: string, field: string) => {
  if (!/^\d+$/.test(value)) throw new BadRequestException(`${field} must be a numeric id`);
  return BigInt(value);
};

const serialize = (declaration: any) => {
  const { evidencePath, ...publicDeclaration } = declaration;
  return {
    ...publicDeclaration,
    hasEvidence: Boolean(evidencePath),
    id: declaration.id.toString(),
    userId: declaration.userId.toString(),
    academicYearId: declaration.academicYearId.toString(),
    sourceId: declaration.sourceId?.toString() ?? null,
    reviewedById: declaration.reviewedById?.toString() ?? null,
    appliedRuleId: declaration.appliedRuleId?.toString() ?? null,
    user: declaration.user
      ? {
          ...declaration.user,
          id: declaration.user.id.toString(),
        }
      : declaration.user,
    academicYear: declaration.academicYear
      ? {
          ...declaration.academicYear,
          id: declaration.academicYear.id.toString(),
        }
      : declaration.academicYear,
    source: declaration.source
      ? {
          ...declaration.source,
          id: declaration.source.id.toString(),
          classificationId: declaration.source.classificationId.toString(),
          classification: declaration.source.classification
            ? {
                ...declaration.source.classification,
                id: declaration.source.classification.id.toString(),
              }
            : declaration.source.classification,
        }
      : declaration.source,
    appliedRule: declaration.appliedRule
      ? {
          ...declaration.appliedRule,
          id: declaration.appliedRule.id.toString(),
          classificationId: declaration.appliedRule.classificationId?.toString() ?? null,
          academicYearId: declaration.appliedRule.academicYearId?.toString() ?? null,
        }
      : declaration.appliedRule,
    authors: declaration.authors?.map((author: any) => ({
      ...author,
      id: author.id.toString(),
      declarationId: author.declarationId.toString(),
      userId: author.userId?.toString() ?? null,
    })),
  };
};

const normalizeComparable = (value?: string | null) =>
  (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/https?:\/\/doi\.org\//g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const normalizePersonName = (value?: string | null) =>
  normalizeComparable(value)
    .replace(/\b(?:gs|pgs|ts|ths|dr|prof)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const personNameMatches = (accountName: string, authorName: string) => {
  const account = normalizePersonName(accountName);
  const author = normalizePersonName(authorName);
  if (!account || !author) return false;
  if (account === author || author.includes(account)) return true;
  return account.split(' ').sort().join(' ') === author.split(' ').sort().join(' ');
};

@Injectable()
export class DeclarationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ruleEngine: DeclarationRuleEngineService,
  ) {}

  private async findById(id: bigint) {
    return this.prisma.declarations.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            academicTitle: true,
            staffCategory: true,
            department: true,
            room: true,
          },
        },
        academicYear: true,
        source: { include: { classification: true } },
        authors: true,
        appliedRule: true,
      },
    });
  }

  private assertOwner(declaration: { userId: bigint }, userId: string, role: ROLE_TYPE) {
    if (role !== ROLE.Admin && declaration.userId.toString() !== userId) {
      throw new ForbiddenException('You cannot modify this declaration');
    }
  }

  private async assertActivityAllowed(userId: string, activityType: string) {
    const user = await this.prisma.users.findUnique({
      where: { id: parseId(userId, 'userId') },
      select: { role: true, staffCategory: true },
    });
    if (
      user?.role === ROLE.Staff &&
      user.staffCategory === STAFF_CATEGORY.Researcher &&
      activityType !== ACTIVITY_TYPE.RESEARCH
    ) {
      throw new ForbiddenException(
        'Nghiên cứu viên chỉ được kê khai hoạt động nghiên cứu khoa học',
      );
    }
    if (
      user?.role === ROLE.Staff &&
      user.staffCategory === STAFF_CATEGORY.Lecturer &&
      ![ACTIVITY_TYPE.RESEARCH, ACTIVITY_TYPE.TEACHING].includes(activityType as any)
    ) {
      throw new ForbiddenException('Giảng viên chỉ được kê khai hoạt động nghiên cứu và giảng dạy');
    }
  }

  private async assertDeclarationAuthorMatchesUser(
    userId: string,
    activityType: string,
    authors?: CreateDeclarationDto['authors'],
  ) {
    if (activityType !== ACTIVITY_TYPE.RESEARCH) return;
    const user = await this.prisma.users.findUnique({
      where: { id: parseId(userId, 'userId') },
      select: { name: true },
    });
    const matched = (authors ?? []).some((author) =>
      personNameMatches(user?.name ?? '', author.authorName),
    );
    if (!matched) {
      throw new BadRequestException('Tên tác giả phải trùng với tên tài khoản của người kê khai');
    }
  }

  private async analyzeEvidenceBuffer(buffer: Buffer, originalName: string) {
    const serviceUrl = getEnv('AI_SERVICE_URL');
    if (!serviceUrl) return null;
    try {
      const form = new FormData();
      form.append(
        'file',
        new Blob([new Uint8Array(buffer)], { type: 'application/pdf' }),
        originalName,
      );
      const response = await axios.post(`${serviceUrl.replace(/\/$/, '')}/analyze`, form, {
        timeout: 120_000,
      });
      return response.data;
    } catch {
      // Uploading evidence must remain available when the optional AI service is down.
      return null;
    }
  }

  private async analyzeEvidence(storagePath: string, originalName: string) {
    return this.analyzeEvidenceBuffer(await readFile(storagePath), originalName);
  }

  async analyzeEvidenceFile(file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Vui lòng chọn tệp PDF minh chứng');
    if (file.buffer.subarray(0, 5).toString() !== '%PDF-') {
      throw new BadRequestException('Tệp tải lên không phải là PDF hợp lệ');
    }
    const result = await this.analyzeEvidenceBuffer(file.buffer, file.originalname);
    if (!result) {
      throw new BadRequestException('Không thể phân tích PDF. Hãy kiểm tra AI service đang chạy.');
    }
    return result;
  }

  async metadataFromUrl(url: string) {
    const serviceUrl = getEnv('AI_SERVICE_URL');
    if (!serviceUrl) throw new BadRequestException('AI service is not configured');
    try {
      const response = await axios.post(
        `${serviceUrl.replace(/\/$/, '')}/analyze-url`,
        { url: url.trim() },
        { timeout: 30_000 },
      );
      return response.data;
    } catch (error: any) {
      const detail = error?.response?.data?.detail || 'Cannot analyze publication URL';
      throw new BadRequestException(detail);
    }
  }

  private normalizeSource(value: string) {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  private async matchPublicationSource(sourceName?: string | null, quartile?: string | null) {
    if (!sourceName) return undefined;
    const normalized = this.normalizeSource(sourceName);
    const sources = await this.prisma.publication_sources.findMany();
    const matches = sources.filter((source) => {
      const candidate = this.normalizeSource(source.name);
      return (
        candidate === normalized || candidate.includes(normalized) || normalized.includes(candidate)
      );
    });
    const normalizedQuartile = quartile?.toUpperCase();
    const match = normalizedQuartile
      ? matches.find((source) => source.quartile === normalizedQuartile) || matches[0]
      : matches[0];
    return match?.id;
  }

  private quartileRuleCode(quartile?: string | null) {
    const normalized = quartile?.toUpperCase();
    return normalized && ['Q1', 'Q2', 'Q3', 'Q4'].includes(normalized)
      ? `RESEARCH_ARTICLE_WOS_SCOPUS_${normalized}`
      : undefined;
  }

  private async ruleCodeFromPublicationSource(sourceId?: bigint) {
    if (!sourceId) return undefined;
    const source = await this.prisma.publication_sources.findUnique({
      where: { id: sourceId },
      include: { classification: true },
    });
    if (!source || !['Q1', 'Q2', 'Q3', 'Q4'].includes(source.quartile || '')) return undefined;
    const classification = this.normalizeSource(source.classification.name);
    if (
      !classification.includes('scopus') &&
      !classification.includes('isi') &&
      !classification.includes('scie')
    ) {
      return undefined;
    }
    return this.quartileRuleCode(source.quartile);
  }

  private async enrichFromUrl(dto: CreateDeclarationDto) {
    if (!dto.url?.trim()) return { dto, metadata: null };
    let metadata: any = null;
    try {
      metadata = await this.metadataFromUrl(dto.url);
    } catch {
      // A declaration can still be saved when the external page is unavailable.
    }
    if (!metadata) return { dto, metadata: null };

    const metadataAuthors = Array.isArray(metadata.authors)
      ? metadata.authors.filter(
          (author: unknown): author is string =>
            typeof author === 'string' && Boolean(author.trim()),
        )
      : [];
    return {
      metadata,
      dto: {
        ...dto,
        name: dto.name?.trim() || metadata.title || undefined,
        publicationYear: dto.publicationYear ?? metadata.publication_year ?? undefined,
        doi: dto.doi?.trim() || metadata.doi || undefined,
        conversionRuleCode: dto.conversionRuleCode || metadata.suggested_rule_code || undefined,
        authors: dto.authors?.length
          ? dto.authors
          : metadataAuthors.map((author, index) => ({
              authorName: author,
              roleType: index === 0 ? 'MAIN_AUTHOR' : 'CO_AUTHOR',
            })),
      },
    };
  }

  async list(userId: string, role: ROLE_TYPE, status?: string, academicYearIdValue?: string) {
    const where: any = {
      status,
      academicYearId: academicYearIdValue
        ? parseId(academicYearIdValue, 'academicYearId')
        : undefined,
    };

    if (role === ROLE.Manager) {
      if (status === DECLARATION_STATUS.DRAFT) return [];
      const tenantId = await this.managerTenantId(userId);
      const tenantUsers = await this.prisma.users.findMany({
        where: { tenantId },
        select: { id: true },
      });
      where.userId = { in: tenantUsers.map((user) => user.id) };
      if (status === 'FEEDBACK') {
        where.feedbackStatus = 'OPEN';
        where.status = {
          in: [
            DECLARATION_STATUS.SUBMITTED,
            DECLARATION_STATUS.APPROVED,
            DECLARATION_STATUS.REJECTED,
          ],
        };
      } else {
        where.status = status ?? {
          in: [
            DECLARATION_STATUS.SUBMITTED,
            DECLARATION_STATUS.APPROVED,
            DECLARATION_STATUS.REJECTED,
          ],
        };
      }
    } else {
      where.userId = role === ROLE.Admin ? undefined : parseId(userId, 'userId');
    }

    const declarations = await this.prisma.declarations.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true, academicTitle: true } },
        academicYear: true,
        source: { include: { classification: true } },
        authors: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return declarations.map(serialize);
  }

  async managerSummary(userId: string, role: ROLE_TYPE, academicYearIdValue?: string) {
    let tenantId: bigint | undefined;
    let where: any = {};
    if (role === ROLE.Manager) {
      tenantId = await this.managerTenantId(userId);
      where = { user: { tenantId } };
    } else if (role !== ROLE.Admin) {
      throw new ForbiddenException('Only managers can access this report');
    }

    const staffUsers = await this.prisma.users.findMany({
      where: role === ROLE.Manager ? { tenantId, role: ROLE.Staff } : { role: ROLE.Staff },
      select: {
        id: true,
        name: true,
        email: true,
        staffCategory: true,
        academicTitle: true,
        degree: true,
        managementRole: true,
        department: true,
        room: true,
      },
      orderBy: { name: 'asc' },
    });
    const requestedAcademicYearId = academicYearIdValue
      ? parseId(academicYearIdValue, 'academicYearId')
      : undefined;
    const academicYear = requestedAcademicYearId
      ? await this.prisma.academic_years.findUnique({
          where: { id: requestedAcademicYearId },
          select: { id: true, name: true, startDate: true, endDate: true, isActive: true },
        })
      : await this.prisma.academic_years.findFirst({
          where: { isActive: true },
          orderBy: { startDate: 'desc' },
          select: { id: true, name: true, startDate: true, endDate: true, isActive: true },
        });
    if (requestedAcademicYearId && !academicYear) {
      throw new NotFoundException('Không tìm thấy năm học được chọn');
    }
    const workingHourNorms = academicYear
      ? await this.prisma.working_hour_norms.findMany({
          where: { academicYearId: academicYear.id },
        })
      : [];
    const targetHoursFor = (staff: (typeof staffUsers)[number]) => {
      const norm = workingHourNorms.find(
        (item) =>
          item.academicTitle === (staff.academicTitle ?? '') &&
          item.degree === (staff.degree ?? ''),
      );
      return norm?.totalHoursNorm ?? 1760;
    };

    const declarations = await this.prisma.declarations.findMany({
      where: academicYear
        ? { ...where, academicYearId: academicYear.id }
        : { ...where, id: BigInt(-1) },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            academicTitle: true,
            staffCategory: true,
            department: true,
            room: true,
          },
        },
        academicYear: true,
        source: { include: { classification: true } },
        authors: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const statuses = {
      total: declarations.length,
      draft: declarations.filter((item) => item.status === DECLARATION_STATUS.DRAFT).length,
      submitted: declarations.filter((item) => item.status === DECLARATION_STATUS.SUBMITTED).length,
      approved: declarations.filter((item) => item.status === DECLARATION_STATUS.APPROVED).length,
      rejected: declarations.filter((item) => item.status === DECLARATION_STATUS.REJECTED).length,
      calculatedHours: declarations.reduce((sum, item) => sum + (item.calculatedHours ?? 0), 0),
    };

    const staffMap = new Map<string, any>(
      staffUsers.map((staff) => [
        staff.id.toString(),
        {
          id: staff.id.toString(),
          name: staff.name,
          email: staff.email,
          staffCategory: staff.staffCategory,
          academicTitle: staff.academicTitle,
          degree: staff.degree,
          managementRole: staff.managementRole,
          department: staff.department,
          room: staff.room,
          targetHours: targetHoursFor(staff),
          declarationCount: 0,
          calculatedHours: 0,
          approvedHours: 0,
          pendingHours: 0,
          submittedCount: 0,
          approvedCount: 0,
          rejectedCount: 0,
          remainingHours: targetHoursFor(staff),
          progressPercent: 0,
          needsAttention: ['Chưa có bản kê khai'],
          declarations: [],
        },
      ]),
    );
    const activityMap = new Map<string, any>();
    const departmentMap = new Map<string, any>();
    const roomMap = new Map<string, any>();
    for (const item of declarations) {
      const staffId = item.user.id.toString();
      const staff = staffMap.get(staffId);
      if (!staff) continue;
      staff.declarationCount += 1;
      const calculatedHours = item.calculatedHours ?? 0;
      staff.calculatedHours += calculatedHours;
      staff.declarations.push(serialize(item));
      if (item.status === DECLARATION_STATUS.SUBMITTED) staff.submittedCount += 1;
      if (item.status === DECLARATION_STATUS.APPROVED) {
        staff.approvedCount += 1;
        staff.approvedHours += calculatedHours;
      }
      if (item.status === DECLARATION_STATUS.SUBMITTED) staff.pendingHours += calculatedHours;
      if (item.status === DECLARATION_STATUS.REJECTED) staff.rejectedCount += 1;

      const department = item.user.department || 'Chưa phân khoa';
      const departmentItem = departmentMap.get(department) ?? {
        department,
        declarationCount: 0,
        calculatedHours: 0,
      };
      departmentItem.declarationCount += 1;
      departmentItem.calculatedHours += item.calculatedHours ?? 0;
      departmentMap.set(department, departmentItem);

      const room = item.user.room || 'Chưa phân phòng/bộ môn';
      const roomItem = roomMap.get(room) ?? {
        room,
        declarationCount: 0,
        calculatedHours: 0,
      };
      roomItem.declarationCount += 1;
      roomItem.calculatedHours += item.calculatedHours ?? 0;
      roomMap.set(room, roomItem);

      const activity = activityMap.get(item.activityType) ?? {
        activityType: item.activityType,
        declarationCount: 0,
        calculatedHours: 0,
      };
      activity.declarationCount += 1;
      activity.calculatedHours += item.calculatedHours ?? 0;
      activityMap.set(item.activityType, activity);
    }

    for (const staff of staffMap.values()) {
      staff.remainingHours = Math.max(staff.targetHours - staff.approvedHours, 0);
      staff.progressPercent = staff.targetHours
        ? Math.min(Math.round((staff.approvedHours / staff.targetHours) * 100), 100)
        : 0;
      staff.needsAttention = [];
      if (staff.remainingHours > 0)
        staff.needsAttention.push(`Còn thiếu ${staff.remainingHours.toFixed(2)} giờ`);
      if (staff.submittedCount > 0)
        staff.needsAttention.push(`${staff.submittedCount} bản kê khai đang chờ duyệt`);
      if (staff.rejectedCount > 0)
        staff.needsAttention.push(`${staff.rejectedCount} bản kê khai cần bổ sung`);
      if (staff.declarationCount === 0) staff.needsAttention.push('Chưa có bản kê khai');
    }

    return {
      academicYear: academicYear
        ? {
            id: academicYear.id.toString(),
            name: academicYear.name,
            startDate: academicYear.startDate,
            endDate: academicYear.endDate,
            isActive: academicYear.isActive,
          }
        : null,
      totals: statuses,
      staff: [...staffMap.values()].sort((a, b) => b.calculatedHours - a.calculatedHours),
      activities: [...activityMap.values()].sort((a, b) => b.calculatedHours - a.calculatedHours),
      departments: [...departmentMap.values()].sort(
        (a, b) => b.calculatedHours - a.calculatedHours,
      ),
      rooms: [...roomMap.values()].sort((a, b) => b.calculatedHours - a.calculatedHours),
    };
  }

  async duplicateCheck(
    userId: string,
    params: {
      name?: string;
      doi?: string;
      url?: string;
      academicYearId?: string;
      excludeId?: string;
    },
  ) {
    const normalizedName = normalizeComparable(params.name);
    const normalizedDoi = normalizeComparable(params.doi);
    const normalizedUrl = normalizeComparable(params.url);
    if (!normalizedName && !normalizedDoi && !normalizedUrl) {
      return { hasDuplicates: false, matches: [] };
    }

    const declarations = await this.prisma.declarations.findMany({
      where: {
        userId: parseId(userId, 'userId'),
        academicYearId: params.academicYearId
          ? parseId(params.academicYearId, 'academicYearId')
          : undefined,
        id: params.excludeId ? { not: parseId(params.excludeId, 'excludeId') } : undefined,
      },
      select: {
        id: true,
        name: true,
        doi: true,
        url: true,
        status: true,
        calculatedHours: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const matches = declarations
      .filter((item) => {
        const sameDoi = normalizedDoi && normalizeComparable(item.doi) === normalizedDoi;
        const sameUrl = normalizedUrl && normalizeComparable(item.url) === normalizedUrl;
        const sameName = normalizedName && normalizeComparable(item.name) === normalizedName;
        return Boolean(sameDoi || sameUrl || sameName);
      })
      .map((item) => ({
        id: item.id.toString(),
        name: item.name,
        doi: item.doi,
        url: item.url,
        status: item.status,
        calculatedHours: item.calculatedHours,
        createdAt: item.createdAt,
      }));

    return { hasDuplicates: matches.length > 0, matches };
  }

  async create(userId: string, dto: CreateDeclarationDto) {
    const enriched = await this.enrichFromUrl(dto);
    dto = enriched.dto;
    await this.assertActivityAllowed(userId, dto.activityType);
    await this.assertDeclarationAuthorMatchesUser(userId, dto.activityType, dto.authors);
    this.validateAuthorAllocations(dto.authors);
    const academicYearId = parseId(dto.academicYearId, 'academicYearId');
    const sourceId = dto.sourceId
      ? parseId(dto.sourceId, 'sourceId')
      : await this.matchPublicationSource(
          enriched.metadata?.source_name,
          enriched.metadata?.quartile,
        );

    const academicYear = await this.prisma.academic_years.findUnique({
      where: { id: academicYearId },
    });
    if (!academicYear) throw new NotFoundException('Academic year not found');

    let catalogRuleCode: string | undefined;
    if (sourceId) {
      const source = await this.prisma.publication_sources.findUnique({ where: { id: sourceId } });
      if (!source) throw new NotFoundException('Publication source not found');
      catalogRuleCode = await this.ruleCodeFromPublicationSource(sourceId);
    }

    const declaration = await this.prisma.declarations.create({
      data: {
        userId: parseId(userId, 'userId'),
        academicYearId,
        activityType: dto.activityType,
        name: dto.name?.trim() || enriched.metadata?.title || 'Minh chứng chờ phân tích',
        conversionRuleCode:
          dto.conversionRuleCode?.trim() ||
          enriched.metadata?.suggested_rule_code ||
          catalogRuleCode ||
          null,
        quantity: dto.quantity ?? 1,
        publicationYear: dto.publicationYear,
        doi: dto.doi?.trim() || undefined,
        url: dto.url,
        sourceId: sourceId ?? null,
        status: DECLARATION_STATUS.DRAFT,
        authors: dto.authors?.length
          ? {
              create: dto.authors.map((author) => ({
                authorName: author.authorName,
                roleType: author.roleType,
                userId: author.userId ? parseId(author.userId, 'author.userId') : undefined,
                allocationPercentage: author.allocationPercentage ?? undefined,
              })),
            }
          : undefined,
        aiConfidence:
          typeof enriched.metadata?.confidence === 'number' ? enriched.metadata.confidence : null,
        aiRawResult: enriched.metadata ?? undefined,
        aiProcessedAt: enriched.metadata ? new Date() : undefined,
      },
      include: {
        user: { select: { id: true, name: true, email: true, academicTitle: true } },
        academicYear: true,
        source: { include: { classification: true } },
        authors: true,
      },
    });

    return serialize(declaration);
  }

  async update(idValue: string, userId: string, role: ROLE_TYPE, dto: CreateDeclarationDto) {
    const id = parseId(idValue, 'id');
    const declaration = await this.findById(id);
    if (!declaration) throw new NotFoundException('Declaration not found');
    this.assertOwner(declaration, userId, role);
    const enriched = await this.enrichFromUrl(dto);
    dto = enriched.dto;
    await this.assertActivityAllowed(userId, dto.activityType);
    await this.assertDeclarationAuthorMatchesUser(userId, dto.activityType, dto.authors);
    if (
      ![DECLARATION_STATUS.DRAFT, DECLARATION_STATUS.REJECTED].includes(declaration.status as any)
    ) {
      throw new BadRequestException('Only draft or rejected declarations can be edited');
    }
    this.validateAuthorAllocations(dto.authors);

    const academicYearId = parseId(dto.academicYearId, 'academicYearId');
    const sourceId = dto.sourceId
      ? parseId(dto.sourceId, 'sourceId')
      : ((await this.matchPublicationSource(
          enriched.metadata?.source_name,
          enriched.metadata?.quartile,
        )) ?? null);
    const academicYear = await this.prisma.academic_years.findUnique({
      where: { id: academicYearId },
    });
    if (!academicYear) throw new NotFoundException('Academic year not found');
    let catalogRuleCode: string | undefined;
    if (sourceId) {
      const source = await this.prisma.publication_sources.findUnique({ where: { id: sourceId } });
      if (!source) throw new NotFoundException('Publication source not found');
      catalogRuleCode = await this.ruleCodeFromPublicationSource(sourceId);
    }

    await this.prisma.declarations.update({
      where: { id },
      data: {
        activityType: dto.activityType,
        name: dto.name?.trim() || enriched.metadata?.title || 'Minh chứng chờ phân tích',
        conversionRuleCode:
          dto.conversionRuleCode?.trim() ||
          enriched.metadata?.suggested_rule_code ||
          catalogRuleCode ||
          null,
        quantity: dto.quantity ?? 1,
        publicationYear: dto.publicationYear ?? null,
        doi: dto.doi?.trim() || null,
        url: dto.url?.trim() || null,
        academicYearId,
        sourceId,
        aiConfidence:
          typeof enriched.metadata?.confidence === 'number' ? enriched.metadata.confidence : null,
        aiRawResult: enriched.metadata ?? null,
        aiProcessedAt: enriched.metadata ? new Date() : null,
        calculatedHours: null,
        appliedRuleId: null,
        appliedRuleSnapshot: {},
        authors: {
          deleteMany: {},
          create: (dto.authors ?? []).map((author) => ({
            authorName: author.authorName,
            roleType: author.roleType,
            userId: author.userId ? parseId(author.userId, 'author.userId') : undefined,
            allocationPercentage: author.allocationPercentage ?? undefined,
          })),
        },
      },
    });

    return serialize(await this.findById(id));
  }

  async remove(idValue: string, userId: string, role: ROLE_TYPE) {
    const id = parseId(idValue, 'id');
    const declaration = await this.findById(id);
    if (!declaration) throw new NotFoundException('Declaration not found');
    this.assertOwner(declaration, userId, role);
    if (
      ![DECLARATION_STATUS.DRAFT, DECLARATION_STATUS.REJECTED].includes(declaration.status as any)
    ) {
      throw new BadRequestException('Only draft or rejected declarations can be deleted');
    }

    await this.prisma.$transaction(async (transaction) => {
      await transaction.declaration_authors.deleteMany({ where: { declarationId: id } });
      await transaction.declarations.delete({ where: { id } });
    });

    if (declaration.evidencePath) await unlink(declaration.evidencePath).catch(() => undefined);
    return { id: id.toString(), deleted: true };
  }

  private validateAuthorAllocations(authors?: CreateDeclarationDto['authors']) {
    if (!authors?.length) return;
    const specified = authors.filter((author) => author.allocationPercentage != null);
    if (!specified.length) return;
    if (specified.length !== authors.length) {
      throw new BadRequestException(
        'Enter a contribution percentage for every author or leave all blank',
      );
    }
    const total = specified.reduce((sum, author) => sum + (author.allocationPercentage ?? 0), 0);
    if (Math.abs(total - 100) > 0.01) {
      throw new BadRequestException('Author contribution percentages must total 100');
    }
  }

  async uploadEvidence(
    idValue: string,
    userId: string,
    role: ROLE_TYPE,
    file?: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('A PDF evidence file is required');
    if (file.buffer.subarray(0, 5).toString() !== '%PDF-') {
      throw new BadRequestException('The uploaded file is not a valid PDF');
    }

    const id = parseId(idValue, 'id');
    const declaration = await this.findById(id);
    if (!declaration) throw new NotFoundException('Declaration not found');
    this.assertOwner(declaration, userId, role);
    if (
      ![DECLARATION_STATUS.DRAFT, DECLARATION_STATUS.REJECTED].includes(declaration.status as any)
    ) {
      throw new BadRequestException(
        'Evidence can only be changed on draft or rejected declarations',
      );
    }

    const storageDirectory = join(process.cwd(), 'uploads', 'evidence');
    const storagePath = join(storageDirectory, `${randomUUID()}.pdf`);
    const originalName = file.originalname.replace(/[\\/]/g, '_').slice(0, 255) || 'evidence.pdf';
    await mkdir(storageDirectory, { recursive: true });
    await writeFile(storagePath, file.buffer, { flag: 'wx' });

    try {
      await this.prisma.declarations.update({
        where: { id },
        data: {
          evidencePath: storagePath,
          evidenceOriginalName: originalName,
          evidenceContentType: 'application/pdf',
          evidenceSize: file.size,
        },
      });
    } catch (error) {
      await unlink(storagePath).catch(() => undefined);
      throw error;
    }

    const aiResult = await this.analyzeEvidence(storagePath, originalName);
    if (aiResult) {
      const aiAuthors = Array.isArray(aiResult.authors)
        ? aiResult.authors.filter(
            (author: unknown): author is string =>
              typeof author === 'string' && Boolean(author.trim()),
          )
        : [];
      const aiSourceId = !declaration.sourceId
        ? await this.matchPublicationSource(aiResult.source_name, aiResult.quartile)
        : undefined;
      const aiData: any = {
        aiConfidence: typeof aiResult.confidence === 'number' ? aiResult.confidence : null,
        aiRawResult: aiResult,
        aiProcessedAt: new Date(),
      };
      if (
        (!declaration.name || declaration.name === 'Minh chứng chờ phân tích') &&
        aiResult.title
      ) {
        aiData.name = aiResult.title;
      }
      if (!declaration.publicationYear && aiResult.publication_year) {
        aiData.publicationYear = aiResult.publication_year;
      }
      if (!declaration.doi && aiResult.doi) aiData.doi = aiResult.doi;
      if (!declaration.conversionRuleCode) {
        aiData.conversionRuleCode =
          aiResult.suggested_rule_code ||
          (aiSourceId ? await this.ruleCodeFromPublicationSource(aiSourceId) : undefined);
      }
      if (aiSourceId) aiData.sourceId = aiSourceId;
      if (!declaration.authors?.length && aiAuthors.length) {
        aiData.authors = {
          create: aiAuthors.map((author: string, index: number) => ({
            authorName: author,
            roleType: index === 0 ? 'MAIN_AUTHOR' : 'CO_AUTHOR',
          })),
        };
      }
      await this.prisma.declarations.update({
        where: { id },
        data: aiData,
      });
    }

    if (declaration.evidencePath) await unlink(declaration.evidencePath).catch(() => undefined);
    return serialize(await this.findById(id));
  }

  async getEvidence(idValue: string, userId: string, role: ROLE_TYPE) {
    const declaration = await this.findById(parseId(idValue, 'id'));
    if (!declaration) throw new NotFoundException('Declaration not found');
    await this.assertCanRead(declaration, userId, role);
    if (!declaration.evidencePath || !declaration.evidenceOriginalName) {
      throw new NotFoundException('No evidence file is attached');
    }
    try {
      await access(declaration.evidencePath);
    } catch {
      throw new NotFoundException('Evidence file is unavailable');
    }
    return {
      path: declaration.evidencePath,
      originalName: declaration.evidenceOriginalName,
      contentType: declaration.evidenceContentType ?? 'application/pdf',
    };
  }

  async get(idValue: string, userId: string, role: ROLE_TYPE) {
    const declaration = await this.findById(parseId(idValue, 'id'));
    if (!declaration) throw new NotFoundException('Declaration not found');
    await this.assertCanRead(declaration, userId, role);
    return serialize(declaration);
  }

  async calculate(idValue: string, userId: string, role: ROLE_TYPE) {
    const id = parseId(idValue, 'id');
    const declaration = await this.findById(id);
    if (!declaration) throw new NotFoundException('Declaration not found');
    this.assertOwner(declaration, userId, role);
    await this.assertActivityAllowed(declaration.userId.toString(), declaration.activityType);
    return serialize(await this.ruleEngine.calculate(id));
  }

  async submit(idValue: string, userId: string, role: ROLE_TYPE) {
    const id = parseId(idValue, 'id');
    const declaration = await this.findById(id);
    if (!declaration) throw new NotFoundException('Declaration not found');
    this.assertOwner(declaration, userId, role);
    await this.assertActivityAllowed(declaration.userId.toString(), declaration.activityType);

    if (
      ![DECLARATION_STATUS.DRAFT, DECLARATION_STATUS.REJECTED].includes(declaration.status as any)
    ) {
      throw new BadRequestException('Only draft or rejected declarations can be submitted');
    }

    await this.ruleEngine.calculate(id);
    const updated = await this.prisma.declarations.update({
      where: { id },
      data: {
        status: DECLARATION_STATUS.SUBMITTED,
        submittedAt: new Date(),
        rejectionReason: null,
      },
    });

    return this.get(updated.id.toString(), userId, role);
  }

  async review(
    idValue: string,
    reviewerId: string,
    reviewerRole: ROLE_TYPE,
    dto: ReviewDeclarationDto,
  ) {
    const id = parseId(idValue, 'id');
    const declaration = await this.findById(id);
    if (!declaration) throw new NotFoundException('Declaration not found');
    if (declaration.status !== DECLARATION_STATUS.SUBMITTED) {
      throw new BadRequestException('Only submitted declarations can be reviewed');
    }
    if (reviewerRole === ROLE.Manager) {
      if (declaration.userId.toString() === reviewerId) {
        throw new ForbiddenException('Managers cannot review their own declarations');
      }
      const managerTenantId = await this.managerTenantId(reviewerId);
      const owner = await this.prisma.users.findUnique({
        where: { id: declaration.userId },
        select: { tenantId: true },
      });
      if (!owner?.tenantId || owner.tenantId !== managerTenantId) {
        throw new ForbiddenException('You cannot review declarations outside your tenant');
      }
    } else if (reviewerRole !== ROLE.Admin) {
      throw new ForbiddenException('You cannot review declarations');
    }
    if (dto.decision === 'REJECTED' && !dto.reason?.trim()) {
      throw new BadRequestException('A rejection reason is required');
    }

    const updated = await this.prisma.declarations.update({
      where: { id },
      data: {
        status: dto.decision,
        reviewedAt: new Date(),
        reviewedById: parseId(reviewerId, 'reviewerId'),
        rejectionReason: dto.decision === 'REJECTED' ? dto.reason : null,
      },
      include: {
        academicYear: true,
        source: { include: { classification: true } },
        authors: true,
        appliedRule: true,
      },
    });

    await this.prisma.notifications.create({
      data: {
        userId: declaration.userId,
        declarationId: declaration.id,
        type:
          dto.decision === DECLARATION_STATUS.APPROVED
            ? 'DECLARATION_APPROVED'
            : 'DECLARATION_REJECTED',
        title:
          dto.decision === DECLARATION_STATUS.APPROVED
            ? 'Bản kê khai đã được duyệt'
            : 'Bản kê khai bị từ chối',
        message:
          dto.decision === DECLARATION_STATUS.APPROVED
            ? `“${declaration.name}” đã được quản lý phê duyệt.`
            : `“${declaration.name}” bị từ chối${dto.reason?.trim() ? `: ${dto.reason.trim()}` : '.'}`,
      },
    });

    return serialize(updated);
  }

  async submitFeedback(
    idValue: string,
    userId: string,
    role: ROLE_TYPE,
    dto: DeclarationFeedbackDto,
  ) {
    const id = parseId(idValue, 'id');
    const declaration = await this.findById(id);
    if (!declaration) throw new NotFoundException('Declaration not found');
    if (role !== ROLE.Staff || declaration.userId.toString() !== userId) {
      throw new ForbiddenException('Only the declaration owner can send feedback');
    }
    if (declaration.activityType !== ACTIVITY_TYPE.TEACHING) {
      throw new BadRequestException('Feedback is only available for teaching assignments');
    }
    if (declaration.status !== DECLARATION_STATUS.APPROVED) {
      throw new BadRequestException('Only approved teaching assignments can receive feedback');
    }
    const message = dto.message?.trim();
    if (!message) throw new BadRequestException('Feedback message is required');

    const updated = await this.prisma.declarations.update({
      where: { id },
      data: {
        feedbackStatus: 'OPEN',
        staffFeedback: message,
        staffFeedbackAt: new Date(),
        managerResponse: null,
        managerResponseAt: null,
      },
    });
    return serialize(await this.findById(updated.id));
  }

  async managerAdjust(
    idValue: string,
    managerId: string,
    role: ROLE_TYPE,
    dto: ManagerAdjustDeclarationDto,
  ) {
    const id = parseId(idValue, 'id');
    const declaration = await this.findById(id);
    if (!declaration) throw new NotFoundException('Declaration not found');
    if (declaration.activityType !== ACTIVITY_TYPE.TEACHING) {
      throw new BadRequestException('Only teaching assignments can be adjusted here');
    }
    if (declaration.feedbackStatus !== 'OPEN') {
      throw new BadRequestException('This declaration has no open feedback');
    }
    if (role === ROLE.Manager) {
      const managerTenantId = await this.managerTenantId(managerId);
      const owner = await this.prisma.users.findUnique({
        where: { id: declaration.userId },
        select: { tenantId: true },
      });
      if (!owner?.tenantId || owner.tenantId !== managerTenantId) {
        throw new ForbiddenException('You cannot adjust declarations outside your tenant');
      }
    } else if (role !== ROLE.Admin) {
      throw new ForbiddenException('Only managers can adjust teaching assignments');
    }

    const response = dto.response?.trim();
    if (!response) throw new BadRequestException('Manager response is required');

    await this.prisma.declarations.update({
      where: { id },
      data: {
        name: dto.name?.trim() || declaration.name,
        quantity: dto.quantity ?? declaration.quantity,
        conversionRuleCode: dto.conversionRuleCode?.trim() || declaration.conversionRuleCode,
        managerResponse: response,
        managerResponseAt: new Date(),
        feedbackStatus: 'RESOLVED',
      },
    });
    await this.ruleEngine.calculate(id);
    return serialize(await this.findById(id));
  }

  private async managerTenantId(managerId: string) {
    const manager = await this.prisma.users.findUnique({
      where: { id: parseId(managerId, 'managerId') },
      select: { tenantId: true },
    });
    if (!manager?.tenantId) {
      throw new ForbiddenException('Manager must belong to a tenant');
    }
    return manager.tenantId;
  }

  private async assertCanRead(
    declaration: { userId: bigint; status: string },
    userId: string,
    role: ROLE_TYPE,
  ) {
    if (role === ROLE.Admin || declaration.userId.toString() === userId) return;
    if (role !== ROLE.Manager || declaration.status === DECLARATION_STATUS.DRAFT) {
      throw new ForbiddenException('You cannot access this declaration');
    }

    const tenantId = await this.managerTenantId(userId);
    const owner = await this.prisma.users.findUnique({
      where: { id: declaration.userId },
      select: { tenantId: true },
    });
    if (!owner?.tenantId || owner.tenantId !== tenantId) {
      throw new ForbiddenException('You cannot access declarations outside your tenant');
    }
  }
}
