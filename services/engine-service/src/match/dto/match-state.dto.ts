import { ApiProperty } from '@nestjs/swagger';

export class MatchStateDto {
  @ApiProperty({
    description: 'Match ID',
    example: '123e4567-e89b-12d3-a456-426614174002',
  })
  matchId: string;

  @ApiProperty({
    description: 'Match status',
    example: 'IN_PROGRESS',
  })
  status: string;

  @ApiProperty({
    description: 'Which player you are (A or B)',
    example: 'A',
  })
  you: string;

  @ApiProperty({
    description: 'Current turn number (1-10)',
    example: 4,
  })
  currentTurn: number;

  @ApiProperty({
    description: 'Current score',
    example: { A: 2, B: 1 },
  })
  score: {
    A: number;
    B: number;
  };

  @ApiProperty({
    description: 'Cards used by each player',
    example: {
      A: ['F2', 'W1', 'E3'],
      B: ['W4', 'E2', 'F1'],
    },
  })
  used: {
    A: string[];
    B: string[];
  };

  @ApiProperty({
    description: 'Winner ID (if match completed)',
    required: false,
  })
  winnerId?: string | null;

  constructor(partial: Partial<MatchStateDto>) {
    Object.assign(this, partial);
  }
}
