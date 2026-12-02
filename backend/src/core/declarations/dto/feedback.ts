import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class DeclarationFeedbackDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(2000)
  message: string;
}
