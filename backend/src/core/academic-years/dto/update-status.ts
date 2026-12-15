import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateAcademicYearStatusDto {
  @IsBoolean()
  @ApiProperty({ example: true })
  isActive: boolean;
}
