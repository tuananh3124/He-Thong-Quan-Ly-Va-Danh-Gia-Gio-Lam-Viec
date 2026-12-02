import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class UpdateConversionRuleDto {
  @IsString()
  @IsOptional()
  @ApiProperty({ required: false })
  code?: string;

  @IsString()
  @IsOptional()
  @ApiProperty({ required: false })
  label?: string;

  @IsString()
  @IsOptional()
  @ApiProperty({ required: false })
  activityType?: string;

  @IsString()
  @IsOptional()
  @ApiProperty({ required: false })
  unit?: string;

  @IsString()
  @IsOptional()
  @ApiProperty({ required: false })
  classificationId?: string;

  @IsString()
  @IsOptional()
  @ApiProperty({ required: false })
  academicYearId?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  @ApiProperty({ required: false })
  hours?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  @ApiProperty({ required: false })
  minHours?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  @ApiProperty({ required: false })
  maxHours?: number;

  @IsInt()
  @IsOptional()
  @ApiProperty({ required: false })
  priority?: number;

  @IsString()
  @IsOptional()
  @ApiProperty({ required: false })
  conditions?: string;

  @IsDateString()
  @IsOptional()
  @ApiProperty({ required: false })
  effectiveFrom?: string;

  @IsDateString()
  @IsOptional()
  @ApiProperty({ required: false })
  effectiveTo?: string;
}
