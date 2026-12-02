import { Injectable, Logger } from '@nestjs/common';
import { getEnv } from '@/utils';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  async sendPasswordResetEmail(to: string, name: string, resetUrl: string) {
    const apiKey = getEnv('RESEND_API_KEY');
    const from = getEnv('MAIL_FROM');

    if (!apiKey || !from) {
      this.logger.warn(`Email service chưa cấu hình. Link đặt lại mật khẩu cho ${to}: ${resetUrl}`);
      return { sent: false, developmentOnly: true };
    }

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: 'Đặt lại mật khẩu hệ thống quản lý giờ làm việc',
        html: `
          <p>Xin chào ${name || 'bạn'},</p>
          <p>Bạn vừa yêu cầu đặt lại mật khẩu. Liên kết có hiệu lực trong thời gian giới hạn:</p>
          <p><a href="${resetUrl}">Đặt lại mật khẩu</a></p>
          <p>Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email này.</p>
        `,
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      this.logger.error(`Không gửi được email đặt lại mật khẩu: ${response.status} ${detail}`);
      throw new Error('Password reset email delivery failed');
    }

    return { sent: true, developmentOnly: false };
  }
}
