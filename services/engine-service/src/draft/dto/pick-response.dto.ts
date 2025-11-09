import { ApiProperty } from '@nestjs/swagger';

export class PickResponseDto {
  @ApiProperty({
    description: 'Whether pick was accepted',
    example: true,
  })
  accepted: boolean;

  @ApiProperty({
    description: 'Pick number',
    example: 7,
  })
  pickNo: number;

  @ApiProperty({
    description: 'Next player to pick',
    example: '123e4567-e89b-12d3-a456-426614174001',
  })
  nextPlayerId: string;

  @ApiProperty({
    description: 'Whether draft is complete',
    example: false,
  })
  draftComplete?: boolean;

  constructor(partial: Partial<PickResponseDto>) {
    Object.assign(this, partial);
  }
}
