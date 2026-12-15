import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { ROLE } from '@projectname/shared';
import { Roles } from '@/common';
import { AcademicYearsService } from './service';
import { CreateAcademicYearDto } from './dto/create';
import { UpdateAcademicYearStatusDto } from './dto/update-status';

@Controller('academic-years')
@ApiBearerAuth()
@Roles(ROLE.Staff, ROLE.Manager, ROLE.Admin)
export class AcademicYearsController {
  constructor(private readonly academicYearsService: AcademicYearsService) {}

  @Get()
  @ApiQuery({ name: 'activeOnly', required: false, type: Boolean })
  list(@Query('activeOnly') activeOnly?: string) {
    return this.academicYearsService.list(activeOnly === 'true');
  }

  @Post()
  @Roles(ROLE.Admin)
  create(@Body() dto: CreateAcademicYearDto) {
    return this.academicYearsService.create(dto);
  }

  @Patch(':id/status')
  @Roles(ROLE.Admin)
  updateStatus(@Param('id') id: string, @Body() dto: UpdateAcademicYearStatusDto) {
    return this.academicYearsService.updateStatus(id, dto.isActive);
  }

  @Delete(':id')
  @Roles(ROLE.Admin)
  remove(@Param('id') id: string) {
    return this.academicYearsService.remove(id);
  }
}
