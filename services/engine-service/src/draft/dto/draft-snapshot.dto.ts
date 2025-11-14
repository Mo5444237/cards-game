import { ApiProperty } from '@nestjs/swagger';

export class DraftSnapshotDto {
  @ApiProperty({
    description: 'Match ID',
    example: '123e4567-e89b-12d3-a456-426614174002',
  })
  matchId: string;

  @ApiProperty({
    description: 'Match status',
    example: 'SUBSET_SELECTION',
  })
  status: string;

  @ApiProperty({
    description: 'Available cards in pool',
    type: 'array',
    items: {
      type: 'object',
      properties: {
        id: { type: 'string', example: 'F7' },
        element: { type: 'string', example: 'FIRE' },
        power: { type: 'number', example: 7 },
      },
    },
  })
  pool: Array<{
    id: string;
    element: string;
    power: number;
  }>;

  @ApiProperty({
    description: 'Current pick index (1-20)',
    example: 7,
  })
  pickIndex: number;

  @ApiProperty({
    description: 'Next player to pick',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  nextPlayerId: string;

  @ApiProperty({
    description: 'Pick history',
    type: 'array',
    items: {
      type: 'object',
      properties: {
        pickNo: { type: 'number', example: 1 },
        playerId: { type: 'string' },
        cardId: { type: 'string', example: 'F7' },
      },
    },
  })
  picks: Array<{
    pickNo: number;
    playerId: string;
    cardId: string;
  }>;

  @ApiProperty({
    description: 'Time left for current pick (seconds)',
    example: 32,
  })
  timeLeftSec: number;

  constructor(partial: Partial<DraftSnapshotDto>) {
    Object.assign(this, partial);
  }
}
