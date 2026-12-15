import { ApiProperty } from '@nestjs/swagger';
import { ROLE, ROLE_TYPE, STAFF_CATEGORY_TYPE } from '@projectname/shared';
import { IsEmail, IsIn, IsOptional, IsString, Matches, MinLength } from 'class-validator';

const ACADEMIC_DEGREES = ['ThS', 'TS', 'PGS', 'GS'] as const;

export class UpdateUserDto {
  @IsString()
  @MinLength(1)
  @IsOptional()
  @ApiProperty({ required: false })
  name?: string;

  @IsEmail()
  @IsOptional()
  @ApiProperty({ required: false })
  email?: string;

  @IsIn(Object.values(ROLE))
  @IsOptional()
  @ApiProperty({ required: false, enum: Object.values(ROLE) })
  role?: ROLE_TYPE;

  @IsIn(['LECTURER', 'RESEARCHER', 'LECTURER_RESEARCHER'])
  @IsOptional()
  @ApiProperty({ required: false, enum: ['LECTURER', 'RESEARCHER', 'LECTURER_RESEARCHER'] })
  staffCategory?: STAFF_CATEGORY_TYPE | null;

  @IsString()
  @Matches(/^\d+$/)
  @IsOptional()
  @ApiProperty({ required: false })
  tenantId?: string | null;

  @IsString()
  @IsOptional()
  @ApiProperty({ required: false })
  academicTitle?: string | null;

  @IsString()
  @IsIn(ACADEMIC_DEGREES)
  @IsOptional()
  @ApiProperty({ required: false, enum: ACADEMIC_DEGREES })
  degree?: string | null;

  @IsString()
  @IsOptional()
  @ApiProperty({ required: false })
  managementRole?: string | null;

  @IsString()
  @IsOptional()
  @ApiProperty({ required: false })
  department?: string | null;

  @IsString()
  @IsOptional()
  @ApiProperty({ required: false })
  room?: string | null;
}
