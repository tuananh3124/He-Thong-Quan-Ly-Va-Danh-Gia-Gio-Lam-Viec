import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/common';
import { CreateAcademicYearDto } from './dto/create';

const serialize = (year: any) => ({
  ...year,
  id: year.id.toString(),
});

@Injectable()
export class AcademicYearsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(activeOnly = false) {
    const years = await this.prisma.academic_years.findMany({
      where: activeOnly ? { isActive: true } : undefined,
      orderBy: { startDate: 'desc' },
    });

    return years.map(serialize);
  }

  async create(dto: CreateAcademicYearDto) {
    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);

    if (endDate <= startDate) {
      throw new BadRequestException('endDate must be after startDate');
    }

    const year = await this.prisma.academic_years.create({
      data: {
        name: dto.name,
        startDate,
        endDate,
        isActive: dto.isActive ?? true,
      },
    });

    return serialize(year);
  }

  async remove(idValue: string) {
    if (!/^\d+$/.test(idValue)) throw new BadRequestException('id must be a numeric id');
    const id = BigInt(idValue);
    const year = await this.prisma.academic_years.findUnique({
      where: { id },
      select: { id: true, _count: { select: { declarations: true } } },
    });
    if (!year) throw new NotFoundException('Academic year not found');
    if (year._count.declarations > 0) {
      throw new BadRequestException('Cannot delete academic year with declarations');
    }

    await this.prisma.$transaction([
      this.prisma.working_hour_norms.deleteMany({ where: { academicYearId: id } }),
      this.prisma.conversion_rules.deleteMany({ where: { academicYearId: id } }),
      this.prisma.academic_years.delete({ where: { id } }),
    ]);

    return { id: idValue, deleted: true };
  }

  async updateStatus(idValue: string, isActive: boolean) {
    if (!/^\d+$/.test(idValue)) throw new BadRequestException('id must be a numeric id');
    const id = BigInt(idValue);
    const year = await this.prisma.academic_years.findUnique({ where: { id } });
    if (!year) throw new NotFoundException('Academic year not found');

    if (!isActive) {
      const activeCount = await this.prisma.academic_years.count({ where: { isActive: true } });
      if (year.isActive && activeCount <= 1) {
        throw new BadRequestException('Phải có ít nhất một năm học đang dùng');
      }
    }

    const updated = await this.prisma.$transaction(async (transaction) => {
      if (isActive) {
        await transaction.academic_years.updateMany({
          where: { isActive: true, id: { not: id } },
          data: { isActive: false },
        });
      }
      return transaction.academic_years.update({ where: { id }, data: { isActive } });
    });

    return serialize(updated);
  }
}
