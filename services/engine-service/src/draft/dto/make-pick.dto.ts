import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class MakePickDto {
  @ApiProperty({
    description: 'Card ID to pick',
    example: 'F7',
  })
  @IsString()
  @IsNotEmpty()
  cardId: string;
}
