import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { LobbyStatus, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import {
  LobbyResponseDto,
  LobbyStatusDto,
  LobbyCreatedDto,
  LobbyJoinedDto,
  MatchStartedDto,
} from './dto';
import {
  LobbyNotFoundException,
  LobbyFullException,
  AlreadyInLobbyException,
  NotInLobbyException,
  LobbyNotFullException,
  NotLobbyOwnerException,
  InvalidLobbyStateException,
} from '../common/exceptions/domain.exceptions';
import { EngineClientService } from '../engine/engine-client.service';
import {
  LobbyWithPlayers,
  isLobbyFull,
  isLobbyOwner,
  isPlayerInLobby,
  canStartLobby,
} from './entities';

@Injectable()
export class LobbyService {
  private readonly logger = new Logger(LobbyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly engineClient: EngineClientService,
  ) {}

  async createLobby(
    userId: string,
    traceId?: string,
  ): Promise<LobbyCreatedDto> {
    this.logger.log(`[${traceId}] Creating lobby for user: ${userId}`);

    // Optional: Check if user is already in an active lobby
    const existingLobby = await this.findUserActiveLobby(userId);
    if (existingLobby) {
      throw new AlreadyInLobbyException(existingLobby.id, traceId);
    }

    // Create lobby with owner
    const lobby = await this.prisma.lobby.create({
      data: {
        ownerId: userId,
        status: LobbyStatus.OPEN,
        players: {
          create: {
            playerId: userId,
          },
        },
      },
      include: {
        players: true,
      },
    });

    this.logger.log(`[${traceId}] Lobby created: ${lobby.id}`);

    return new LobbyCreatedDto({
      lobbyId: lobby.id,
      status: lobby.status,
    });
  }

  async joinLobby(
    lobbyId: string,
    userId: string,
    traceId?: string,
  ): Promise<LobbyJoinedDto> {
    this.logger.log(`[${traceId}] User ${userId} joining lobby ${lobbyId}`);

    // Check if user is already in another lobby
    const existingLobby = await this.findUserActiveLobby(userId);
    if (existingLobby && existingLobby.id !== lobbyId) {
      throw new AlreadyInLobbyException(existingLobby.id, traceId);
    }

    // Get lobby with players
    const lobby = await this.findLobbyWithPlayers(lobbyId, traceId);

    // Validate lobby state
    if (lobby.status !== LobbyStatus.OPEN) {
      throw new InvalidLobbyStateException(lobbyId, lobby.status, traceId);
    }

    // Check if already in this lobby
    if (isPlayerInLobby(lobby, userId)) {
      // Already joined, return current state (idempotent)
      return new LobbyJoinedDto({
        lobbyId: lobby.id,
        status: lobby.status,
        players: lobby.players.map((p) => p.playerId),
      });
    }

    // Check if lobby is full
    if (isLobbyFull(lobby)) {
      throw new LobbyFullException(lobbyId, traceId);
    }

    // Add player to lobby
    await this.prisma.lobbyPlayer.create({
      data: {
        lobbyId: lobby.id,
        playerId: userId,
      },
    });

    // Update lobby status to FULL if now at capacity
    const updatedLobby = await this.prisma.lobby.update({
      where: { id: lobbyId },
      data: {
        status: LobbyStatus.FULL,
      },
      include: {
        players: true,
      },
    });

    this.logger.log(`[${traceId}] User ${userId} joined lobby ${lobbyId}`);

    return new LobbyJoinedDto({
      lobbyId: updatedLobby.id,
      status: updatedLobby.status,
      players: updatedLobby.players.map((p) => p.playerId),
    });
  }

  async leaveLobby(
    lobbyId: string,
    userId: string,
    traceId?: string,
  ): Promise<void> {
    this.logger.log(`[${traceId}] User ${userId} leaving lobby ${lobbyId}`);

    // Get lobby with players
    const lobby = await this.findLobbyWithPlayers(lobbyId, traceId);

    // Check if user is in the lobby
    if (!isPlayerInLobby(lobby, userId)) {
      throw new NotInLobbyException(lobbyId, traceId);
    }

    // Cannot leave if match already started
    if (lobby.status === LobbyStatus.STARTED) {
      throw new InvalidLobbyStateException(lobbyId, lobby.status, traceId);
    }

    // Remove player from lobby
    await this.prisma.lobbyPlayer.delete({
      where: {
        lobbyId_playerId: {
          lobbyId,
          playerId: userId,
        },
      },
    });

    // Get remaining players
    const remainingPlayers = lobby.players.filter((p) => p.playerId !== userId);

    if (remainingPlayers.length === 0) {
      // Last player left, cancel lobby
      await this.prisma.lobby.update({
        where: { id: lobbyId },
        data: { status: LobbyStatus.CANCELLED },
      });
      this.logger.log(`[${traceId}] Lobby ${lobbyId} cancelled (no players)`);
    } else if (isLobbyOwner(lobby, userId)) {
      // Owner left, transfer ownership to remaining player
      await this.prisma.lobby.update({
        where: { id: lobbyId },
        data: {
          ownerId: remainingPlayers[0].playerId,
          status: LobbyStatus.OPEN,
        },
      });
      this.logger.log(
        `[${traceId}] Ownership transferred to ${remainingPlayers[0].playerId}`,
      );
    } else {
      // Regular player left, reopen lobby
      await this.prisma.lobby.update({
        where: { id: lobbyId },
        data: { status: LobbyStatus.OPEN },
      });
    }

    this.logger.log(`[${traceId}] User ${userId} left lobby ${lobbyId}`);
  }

  async getLobbyStatus(
    lobbyId: string,
    userId: string,
    traceId?: string,
  ): Promise<LobbyStatusDto> {
    this.logger.debug(`[${traceId}] Getting status for lobby ${lobbyId}`);

    const lobby = await this.findLobbyWithPlayers(lobbyId, traceId);

    // Optional: Check if user is participant (for visibility control)
    if (!isPlayerInLobby(lobby, userId)) {
      throw new NotInLobbyException(lobbyId, traceId);
    }

    return new LobbyStatusDto({
      lobbyId: lobby.id,
      status: lobby.status,
      ownerId: lobby.ownerId,
      players: lobby.players.map((p) => p.playerId),
    });
  }

  async listLobbies(
    userId: string,
    statusFilter?: string,
    traceId?: string,
  ): Promise<LobbyResponseDto[]> {
    this.logger.debug(`[${traceId}] Listing lobbies for user ${userId}`);

    // Build filter criteria
    const where: Prisma.LobbyWhereInput = {};

    // Filter by status if provided
    if (statusFilter) {
      const statusValues = statusFilter
        .split(',')
        .map((s) => s.trim().toUpperCase()) as LobbyStatus[];
      where.status = { in: statusValues };
    } else {
      // By default, only show OPEN and FULL lobbies (not cancelled or started)
      where.status = { in: [LobbyStatus.OPEN, LobbyStatus.FULL] };
    }

    // Get all matching lobbies with players
    const lobbies = await this.prisma.lobby.findMany({
      where,
      include: {
        players: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: 50, // Limit to 50 most recent lobbies
    });

    // Map to response DTOs
    return lobbies.map(
      (lobby) =>
        new LobbyResponseDto({
          lobbyId: lobby.id,
          status: lobby.status,
          ownerId: lobby.ownerId,
          players: lobby.players.map((p) => p.playerId),
          createdAt: lobby.createdAt.toISOString(),
          updatedAt: lobby.updatedAt.toISOString(),
        }),
    );
  }

  async getLobbyDetails(
    lobbyId: string,
    userId: string,
    traceId?: string,
  ): Promise<LobbyResponseDto> {
    this.logger.debug(`[${traceId}] Getting details for lobby ${lobbyId}`);

    const lobby = await this.findLobbyWithPlayers(lobbyId, traceId);

    // Check if user is participant
    if (!isPlayerInLobby(lobby, userId)) {
      throw new NotInLobbyException(lobbyId, traceId);
    }

    return new LobbyResponseDto({
      lobbyId: lobby.id,
      status: lobby.status,
      ownerId: lobby.ownerId,
      players: lobby.players.map((p) => p.playerId),
      createdAt: lobby.createdAt.toISOString(),
      updatedAt: lobby.updatedAt.toISOString(),
    });
  }

  async startMatch(
    lobbyId: string,
    userId: string,
    traceId?: string,
    idempotencyKey?: string,
  ): Promise<MatchStartedDto> {
    this.logger.log(`[${traceId}] Starting match for lobby ${lobbyId}`);

    const lobby = await this.findLobbyWithPlayers(lobbyId, traceId);

    // Validate user is the owner
    if (!isLobbyOwner(lobby, userId)) {
      throw new NotLobbyOwnerException(lobbyId, traceId);
    }

    // Validate lobby can be started
    if (!canStartLobby(lobby)) {
      throw new LobbyNotFullException(lobbyId, traceId);
    }

    // Get player IDs
    const [playerA, playerB] = lobby.players.map((p) => p.playerId);

    // Call Engine Service to create and start match
    const matchId = await this.engineClient.createMatch(
      playerA,
      playerB,
      traceId,
      idempotencyKey,
    );

    // Generate new idempotency key for start match to avoid cache collision
    const startIdempotencyKey = randomUUID();
    const matchResult = await this.engineClient.startMatch(
      matchId,
      traceId,
      startIdempotencyKey,
    );

    // Update lobby status to STARTED
    await this.prisma.lobby.update({
      where: { id: lobbyId },
      data: { status: LobbyStatus.STARTED },
    });

    this.logger.log(
      `[${traceId}] Match ${matchId} started for lobby ${lobbyId}`,
    );

    return new MatchStartedDto({
      matchId: matchResult.matchId,
      status: matchResult.status,
    });
  }

  private async findLobbyWithPlayers(
    lobbyId: string,
    traceId?: string,
  ): Promise<LobbyWithPlayers> {
    const lobby = await this.prisma.lobby.findUnique({
      where: { id: lobbyId },
      include: { players: true },
    });

    if (!lobby) {
      throw new LobbyNotFoundException(lobbyId, traceId);
    }

    return lobby;
  }

  private async findUserActiveLobby(
    userId: string,
  ): Promise<{ id: string } | null> {
    const lobbyPlayer = await this.prisma.lobbyPlayer.findFirst({
      where: {
        playerId: userId,
        lobby: {
          status: {
            in: [LobbyStatus.OPEN, LobbyStatus.FULL],
          },
        },
      },
      include: {
        lobby: {
          select: { id: true },
        },
      },
    });

    return lobbyPlayer?.lobby || null;
  }
}
