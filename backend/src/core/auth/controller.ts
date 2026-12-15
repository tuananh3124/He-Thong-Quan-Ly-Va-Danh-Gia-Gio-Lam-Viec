import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { AuthService } from './service';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Public, Payload, Roles } from '@/common';
import { LoginUserDto, RefreshTokenDto } from './dto/login';
import { ForgotPasswordDto, ResetPasswordDto } from './dto/password-reset';
import { ILoginResponseType, ROLE } from '@projectname/shared';
import { IPayloadType } from '@/common/decorators/types';
import { UpdateProfileDto } from './dto/profile';
import { ChangePasswordDto } from './dto/change-password';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('sessions')
  @Public()
  login(@Body() { email, password }: LoginUserDto): Promise<ILoginResponseType> {
    return this.authService.login({
      email,
      password,
    });
  }

  @Post('admin/sessions')
  @Public()
  adminLogin(@Body() { email, password }: LoginUserDto): Promise<ILoginResponseType> {
    return this.authService.login({
      email,
      password,
      isAdmin: true,
    });
  }

  @Post('refresh')
  @Public()
  refresh(@Body() { refreshToken }: RefreshTokenDto): Promise<ILoginResponseType> {
    return this.authService.refresh(refreshToken);
  }

  @Post('forgot-password')
  @Public()
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.requestPasswordReset(dto.email);
  }

  @Post('reset-password')
  @Public()
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto.token, dto.newPassword);
  }

  @Get()
  @ApiBearerAuth()
  @Roles(ROLE.Admin, ROLE.Manager, ROLE.Staff)
  async auth(@Payload('userId') userId: IPayloadType['userId']) {
    return this.authService.auth({
      userId,
    });
  }

  @Patch()
  @ApiBearerAuth()
  @Roles(ROLE.Admin, ROLE.Manager, ROLE.Staff)
  updateProfile(
    @Payload('userId') userId: IPayloadType['userId'],
    @Body() dto: UpdateProfileDto,
  ) {
    return this.authService.updateProfile(userId, dto);
  }

  @Patch('password')
  @ApiBearerAuth()
  @Roles(ROLE.Admin, ROLE.Manager, ROLE.Staff)
  changePassword(
    @Payload('userId') userId: IPayloadType['userId'],
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(userId, dto);
  }
}
