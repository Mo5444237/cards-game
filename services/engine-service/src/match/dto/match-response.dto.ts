import { ApiProperty } from '@nestjs/swagger';

export class MatchCreatedDto {
  @ApiProperty({
    description: 'Match ID',
    example: '123e4567-e89b-12d3-a456-426614174002',
  })
  matchId: string;

  @ApiProperty({
    description: 'Match status',
    example: 'CREATED',
    enum: [
      'CREATED',
      'SUBSET_SELECTION',
      'IN_PROGRESS',
      'COMPLETED',
      'CANCELLED',
      'FORFEITED',
    ],
  })
  status: string;

  constructor(partial: Partial<MatchCreatedDto>) {
    Object.assign(this, partial);
  }
}

export class MatchStartedDto {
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
    description: 'Current turn number',
    example: 1,
  })
  currentTurn: number;

  constructor(partial: Partial<MatchStartedDto>) {
    Object.assign(this, partial);
  }
}
