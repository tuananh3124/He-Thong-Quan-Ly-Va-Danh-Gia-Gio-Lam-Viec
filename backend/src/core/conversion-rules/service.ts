import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/common';
import { CreateConversionRuleDto } from './dto/create';
import { UpdateConversionRuleDto } from './dto/update';

const idOf = (value: string | undefined, field: string) => {
  if (value === undefined) return undefined;
  if (!/^\d+$/.test(value)) throw new BadRequestException(`${field} must be a numeric id`);
  return BigInt(value);
};

const serialize = (rule: any) => ({
  ...rule,
  id: rule.id.toString(),
  classificationId: rule.classificationId?.toString() ?? null,
  academicYearId: rule.academicYearId?.toString() ?? null,
  classification: rule.classification
    ? { ...rule.classification, id: rule.classification.id.toString() }
    : rule.classification,
  academicYear: rule.academicYear
    ? { ...rule.academicYear, id: rule.academicYear.id.toString() }
    : rule.academicYear,
});

@Injectable()
export class ConversionRulesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(params: { activityType?: string; academicYearId?: string }) {
    const rules = await this.prisma.conversion_rules.findMany({
      where: {
        activityType: params.activityType,
        academicYearId: idOf(params.academicYearId, 'academicYearId'),
      },
      include: { classification: true, academicYear: true },
      orderBy: [{ priority: 'desc' }, { id: 'desc' }],
    });

    return rules.map(serialize);
  }

  async create(dto: CreateConversionRuleDto) {
    const rule = await this.prisma.conversion_rules.create({
      data: {
        code: dto.code,
        label: dto.label,
        activityType: dto.activityType,
        unit: dto.unit,
        minHours: dto.minHours,
        maxHours: dto.maxHours,
        classificationId: idOf(dto.classificationId, 'classificationId'),
        academicYearId: idOf(dto.academicYearId, 'academicYearId'),
        hours: dto.hours,
        priority: dto.priority ?? 0,
        conditions: dto.conditions,
        effectiveFrom: dto.effectiveFrom ? new Date(dto.effectiveFrom) : undefined,
        effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : undefined,
      },
      include: { classification: true, academicYear: true },
    });

    return serialize(rule);
  }

  async update(idValue: string, dto: UpdateConversionRuleDto) {
    const id = idOf(idValue, 'id');
    const existing = await this.prisma.conversion_rules.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Conversion rule not found');

    const data: Record<string, unknown> = {};
    if (dto.code !== undefined) data.code = dto.code;
    if (dto.label !== undefined) data.label = dto.label;
    if (dto.activityType !== undefined) data.activityType = dto.activityType;
    if (dto.unit !== undefined) data.unit = dto.unit;
    if (dto.hours !== undefined) data.hours = dto.hours;
    if (dto.minHours !== undefined) data.minHours = dto.minHours;
    if (dto.maxHours !== undefined) data.maxHours = dto.maxHours;
    if (dto.priority !== undefined) data.priority = dto.priority;
    if (dto.conditions !== undefined) data.conditions = dto.conditions;
    if (dto.classificationId !== undefined) data.classificationId = idOf(dto.classificationId, 'classificationId');
    if (dto.academicYearId !== undefined) data.academicYearId = idOf(dto.academicYearId, 'academicYearId');
    if (dto.effectiveFrom !== undefined) data.effectiveFrom = new Date(dto.effectiveFrom);
    if (dto.effectiveTo !== undefined) data.effectiveTo = new Date(dto.effectiveTo);

    const rule = await this.prisma.conversion_rules.update({
      where: { id },
      data,
      include: { classification: true, academicYear: true },
    });

    return serialize(rule);
  }

  async remove(idValue: string) {
    const id = idOf(idValue, 'id');
    const existing = await this.prisma.conversion_rules.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Conversion rule not found');

    const usedCount = await this.prisma.declarations.count({ where: { appliedRuleId: id } });
    if (usedCount > 0) {
      throw new BadRequestException('Cannot delete conversion rule used by declarations');
    }

    await this.prisma.conversion_rules.delete({ where: { id } });
    return { id: idValue, deleted: true };
  }
}
