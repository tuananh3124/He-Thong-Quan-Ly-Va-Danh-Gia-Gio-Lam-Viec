import { BadRequestException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '@/common';
import { getEnv } from '@/utils';
import { ILoginResponseType, ROLE } from '@projectname/shared';
import { UpdateProfileDto } from './dto/profile';
import { ChangePasswordDto } from './dto/change-password';
import { MailService } from './mail.service';

const passwordHashRounds = 10;

@Injectable()
export class AuthService {
  constructor(
    private jwtService: JwtService,
    private prisma: PrismaService,
    private mailService: MailService,
  ) {}

  private createTokens(userId: bigint) {
    const payload = { userId: userId.toString() };

    return {
      accessToken: this.jwtService.sign(payload, {
        secret: getEnv('JWT_SECRET_KEY'),
        expiresIn: '3d',
      }),
      refreshToken: this.jwtService.sign(payload, {
        secret: getEnv('JWT_REFRESH_SECRET_KEY'),
        expiresIn: '7d',
      }),
    };
  }

  private toAuthUser(user: {
    id: bigint;
    name: string;
    email: string;
    role: string;
    staffCategory: string | null;
    academicTitle: string | null;
    degree: string | null;
    managementRole: string | null;
    department: string | null;
    room: string | null;
  }): ILoginResponseType['user'] {
    return {
      id: user.id.toString(),
      name: user.name,
      email: user.email,
      role: user.role as ILoginResponseType['user']['role'],
      staffCategory: user.staffCategory as ILoginResponseType['user']['staffCategory'],
      academicTitle: user.academicTitle,
      degree: user.degree,
      managementRole: user.managementRole,
      department: user.department,
      room: user.room,
    };
  }

  async login(params: {
    email: string;
    password: string;
    isAdmin?: boolean;
  }): Promise<ILoginResponseType> {
    const { email, password, isAdmin } = params;

    const user = await this.prisma.users.findFirst({
      where: {
        email: {
          equals: email,
          mode: 'insensitive',
        },
        role: isAdmin ? ROLE.Admin : { in: [ROLE.Staff, ROLE.Manager] },
      },
    });

    if (!user) {
      throw new UnauthorizedException("Can't find this user, please try again.");
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid password');
    }

    const tokens = this.createTokens(user.id);

    this.prisma.users
      .update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      })
      .catch(() => null);

    return { ...tokens, user: this.toAuthUser(user) };
  }

  async refresh(refreshToken: string): Promise<ILoginResponseType> {
    let payload: { userId?: string };

    try {
      payload = (await this.jwtService.verifyAsync(refreshToken, {
        secret: getEnv('JWT_REFRESH_SECRET_KEY'),
      })) as { userId?: string };
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (!payload.userId) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.prisma.users.findUnique({
      where: { id: BigInt(payload.userId) },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return { ...this.createTokens(user.id), user: this.toAuthUser(user) };
  }

  async requestPasswordReset(email: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.prisma.users.findFirst({
      where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
      select: { id: true, email: true, name: true },
    });

    const response = {
      message: 'Nếu email tồn tại, liên kết đặt lại mật khẩu đã được gửi.',
    };
    if (!user) return response;

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const ttlMinutes = Math.max(5, Number(getEnv('PASSWORD_RESET_TTL_MINUTES') || 30));
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

    await this.prisma.password_reset_tokens.deleteMany({
      where: { userId: user.id, usedAt: null },
    });
    await this.prisma.password_reset_tokens.create({
      data: { userId: user.id, tokenHash, expiresAt },
    });

    const frontendUrl = (getEnv('FRONTEND_URL') || 'http://localhost:5173').replace(/\/$/, '');
    const resetUrl = `${frontendUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
    const mailConfigured = Boolean(getEnv('RESEND_API_KEY') && getEnv('MAIL_FROM'));
    try {
      const delivery = await this.mailService.sendPasswordResetEmail(user.email, user.name, resetUrl);
      if (delivery.developmentOnly && !mailConfigured && getEnv('NODE_ENV') === 'local') {
        return { ...response, developmentResetUrl: resetUrl };
      }
    } catch {
      if (!mailConfigured && getEnv('NODE_ENV') === 'local') {
        return { ...response, developmentResetUrl: resetUrl };
      }
      throw new BadRequestException(
        'Không thể gửi email đặt lại mật khẩu. Hãy kiểm tra địa chỉ người gửi và miền đã xác minh trên Resend.',
      );
    }
    return response;
  }

  async resetPassword(token: string, newPassword: string) {
    const tokenHash = createHash('sha256').update(token.trim()).digest('hex');
    const resetToken = await this.prisma.password_reset_tokens.findFirst({
      where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, userId: true },
    });
    if (!resetToken) {
      throw new BadRequestException('Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn');
    }

    const password = await bcrypt.hash(newPassword, passwordHashRounds);
    await this.prisma.$transaction([
      this.prisma.users.update({ where: { id: resetToken.userId }, data: { password } }),
      this.prisma.password_reset_tokens.update({
        where: { id: resetToken.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.password_reset_tokens.deleteMany({
        where: { userId: resetToken.userId, id: { not: resetToken.id } },
      }),
    ]);

    return { message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập lại.' };
  }

  async auth(params: { userId: string }) {
    const { userId } = params;

    const user = await this.prisma.users.findUnique({
      where: {
        id: BigInt(userId),
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return {
      user: this.toAuthUser(user),
      permissions: [],
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const existing = await this.prisma.users.findUnique({
      where: { id: BigInt(userId) },
      select: { role: true },
    });
    if (!existing) throw new NotFoundException('User not found');

    const isStaff = existing.role === ROLE.Staff;
    const user = await this.prisma.users.update({
      where: { id: BigInt(userId) },
      data: {
        ...(isStaff
          ? {}
          : {
              name: dto.name?.trim(),
              academicTitle: dto.academicTitle?.trim() || null,
              degree: dto.degree?.trim() || null,
              managementRole: dto.managementRole?.trim() || null,
              department: dto.department?.trim() || null,
              room: dto.room?.trim() || null,
            }),
      },
    });
    return { user: this.toAuthUser(user), permissions: [] };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.users.findUnique({
      where: { id: BigInt(userId) },
      select: { id: true, password: true },
    });
    if (!user) throw new NotFoundException('User not found');

    const currentPasswordValid = await bcrypt.compare(dto.currentPassword, user.password);
    if (!currentPasswordValid) throw new UnauthorizedException('Invalid current password');
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('New password must be different');
    }

    const password = await bcrypt.hash(dto.newPassword, passwordHashRounds);
    await this.prisma.$transaction([
      this.prisma.users.update({ where: { id: user.id }, data: { password } }),
      this.prisma.password_reset_tokens.deleteMany({ where: { userId: user.id } }),
    ]);

    return { message: 'Đổi mật khẩu thành công.' };
  }
}
