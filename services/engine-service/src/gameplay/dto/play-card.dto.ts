import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class PlayCardDto {
  @ApiProperty({
    description: 'Card ID to play from selected deck',
    example: 'F7',
  })
  @IsString()
  @IsNotEmpty()
  cardId: string;
}
