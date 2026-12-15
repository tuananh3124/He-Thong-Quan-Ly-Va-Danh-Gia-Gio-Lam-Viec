import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

const ACADEMIC_DEGREES = ['ThS', 'TS', 'PGS', 'GS'] as const;

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @ApiPropertyOptional()
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  @ApiPropertyOptional()
  academicTitle?: string;

  @IsOptional()
  @IsString()
  @IsIn(ACADEMIC_DEGREES)
  @MaxLength(120)
  @ApiPropertyOptional({ enum: ACADEMIC_DEGREES })
  degree?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  @ApiPropertyOptional()
  managementRole?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  @ApiPropertyOptional()
  department?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  @ApiPropertyOptional()
  room?: string;
}
