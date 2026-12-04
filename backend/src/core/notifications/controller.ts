import { Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ROLE } from '@projectname/shared';
import { Payload, Roles } from '@/common';
import { IPayloadType } from '@/common/decorators/types';
import { NotificationsService } from './service';

@Controller('notifications')
@ApiBearerAuth()
@Roles(ROLE.Staff, ROLE.Manager, ROLE.Admin)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiQuery({ name: 'limit', required: false })
  list(@Payload('userId') userId: IPayloadType['userId'], @Query('limit') limit?: string) {
    return this.notificationsService.list(userId, limit);
  }

  @Patch('read-all')
  markAllRead(@Payload('userId') userId: IPayloadType['userId']) {
    return this.notificationsService.markAllRead(userId);
  }

  @Patch(':id/read')
  markRead(
    @Param('id') id: string,
    @Payload('userId') userId: IPayloadType['userId'],
  ) {
    return this.notificationsService.markRead(userId, id);
  }
}
