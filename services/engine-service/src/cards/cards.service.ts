import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { Card } from './cards.types';

@Injectable()
export class CardsService implements OnModuleInit {
  private readonly logger = new Logger(CardsService.name);
  private readonly cardsBaseUrl: string;
  private readonly useMockCards: boolean;
  private cardsCache: Card[] = [];

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.cardsBaseUrl =
      this.configService.get<string>('CARDS_SERVICE_URL') ||
      'https://cards-service:8000';

    // Allow mock mode via environment variable only
    this.useMockCards =
      this.configService.get<string>('USE_MOCK_CARDS') === 'true';
  }

  async onModuleInit() {
    // Load cards catalog at startup
    await this.loadCardsCatalog();
  }

  private async loadCardsCatalog(): Promise<void> {
    // If mock mode is enabled, skip external service
    if (this.useMockCards) {
      this.logger.warn('Using MOCK cards catalog (USE_MOCK_CARDS=true)');
      this.cardsCache = this.generateMockCards();
      return;
    }

    try {
      this.logger.log('Loading cards catalog from Cards Service...');
      const response = await firstValueFrom(
        this.httpService.get<{
          data: Array<{
            id: string;
            name: string;
            element: string;
            power: number;
            imageUrl: string;
            description: string;
          }>;
          meta: { total: number };
        }>(`${this.cardsBaseUrl}/cards`, {
          timeout: 5000, // 5 second timeout
        }),
      );

      // Transform cards service response to our Card interface
      this.cardsCache = (response.data.data || []).map((card) => ({
        id: card.id,
        element: card.element as 'FIRE' | 'WATER' | 'EARTH',
        power: card.power,
      }));

      this.logger.log(
        `Loaded ${this.cardsCache.length} cards from Cards Service`,
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(
        `Failed to load cards from ${this.cardsBaseUrl}: ${errorMessage}`,
      );
      this.logger.warn('Falling back to MOCK cards catalog');
      this.cardsCache = this.generateMockCards();
    }
  }

  getAllCards(): Card[] {
    return [...this.cardsCache];
  }

  getCardById(cardId: string): Card | undefined {
    return this.cardsCache.find((c) => c.id === cardId);
  }

  getCardsByElement(element: 'FIRE' | 'WATER' | 'EARTH'): Card[] {
    return this.cardsCache.filter((c) => c.element === element);
  }

  // Generate a draft pool: 8 cards per element (24 total)
  generateDraftPool(): Card[] {
    const pool: Card[] = [];
    const elements: Array<'FIRE' | 'WATER' | 'EARTH'> = [
      'FIRE',
      'WATER',
      'EARTH',
    ];

    for (const element of elements) {
      const elementCards = this.getCardsByElement(element);
      // Randomly select 8 cards of this element
      const shuffled = [...elementCards].sort(() => Math.random() - 0.5);
      pool.push(...shuffled.slice(0, 8));
    }

    // Shuffle the entire pool
    return pool.sort(() => Math.random() - 0.5);
  }

  // Mock data generator for development
  private generateMockCards(): Card[] {
    const cards: Card[] = [];
    const elements: Array<'FIRE' | 'WATER' | 'EARTH'> = [
      'FIRE',
      'WATER',
      'EARTH',
    ];

    for (const element of elements) {
      const prefix = element[0]; // F, W, E
      for (let power = 1; power <= 10; power++) {
        cards.push({
          id: `${prefix}${power}`,
          element,
          power,
        });
      }
    }

    return cards;
  }

  // Refresh catalog
  async refreshCatalog(): Promise<void> {
    await this.loadCardsCatalog();
  }
}
