export interface Card {
  id: string; // e.g., "F1", "W5", "E8"
  element: 'FIRE' | 'WATER' | 'EARTH';
  power: number; // 1-10
}

export type DraftCard = Card;
