import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '@/common';

const parseId = (value: string, field: string) => {
  if (!/^\d+$/.test(value)) throw new BadRequestException(`${field} must be a numeric id`);
  return BigInt(value);
};

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  private serialize(row: any) {
    return {
      id: row.id.toString(),
      userId: row.userId.toString(),
      declarationId: row.declarationId?.toString() ?? null,
      type: row.type,
      title: row.title,
      message: row.message,
      isRead: row.isRead,
      createdAt: row.createdAt,
    };
  }

  async list(userId: string, limitValue?: string) {
    const parsedLimit = Number(limitValue ?? 20);
    const take = Number.isFinite(parsedLimit)
      ? Math.min(Math.max(Math.trunc(parsedLimit), 1), 50)
      : 20;
    const rows = await this.prisma.notifications.findMany({
      where: { userId: parseId(userId, 'userId') },
      orderBy: { createdAt: 'desc' },
      take,
    });
    return {
      notifications: rows.map((row) => this.serialize(row)),
      unreadCount: rows.reduce((count, row) => count + (row.isRead ? 0 : 1), 0),
    };
  }

  async markRead(userId: string, idValue: string) {
    const id = parseId(idValue, 'id');
    await this.prisma.notifications.updateMany({
      where: { id, userId: parseId(userId, 'userId') },
      data: { isRead: true },
    });
    return { id: id.toString(), isRead: true };
  }

  async markAllRead(userId: string) {
    const result = await this.prisma.notifications.updateMany({
      where: { userId: parseId(userId, 'userId'), isRead: false },
      data: { isRead: true },
    });
    return { updated: result.count };
  }
}
