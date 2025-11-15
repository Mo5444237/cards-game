import {
  Controller,
  Post,
  Get,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
  Query,
} from '@nestjs/common';
import { LobbyService } from './lobby.service';
import { JwtAuthGuard } from '../common/guards';
import { CurrentUserId, IdempotencyKey } from '../common/decorators';
import {
  LobbyCreatedDto,
  LobbyJoinedDto,
  LobbyStatusDto,
  MatchStartedDto,
  LobbyParamsDto,
  LobbyResponseDto,
} from './dto';

@Controller('lobbies')
@UseGuards(JwtAuthGuard)
export class LobbyController {
  constructor(private readonly lobbyService: LobbyService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  async listLobbies(
    @CurrentUserId() userId: string,
    @Query('status') status?: string,
  ): Promise<LobbyResponseDto[]> {
    return this.lobbyService.listLobbies(userId, status);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createLobby(
    @CurrentUserId() userId: string,
    @IdempotencyKey() idempotencyKey?: string,
  ): Promise<LobbyCreatedDto> {
    return this.lobbyService.createLobby(userId, idempotencyKey);
  }

  @Post(':id/join')
  @HttpCode(HttpStatus.OK)
  async joinLobby(
    @Param() params: LobbyParamsDto,
    @CurrentUserId() userId: string,
    @IdempotencyKey() idempotencyKey?: string,
  ): Promise<LobbyJoinedDto> {
    return this.lobbyService.joinLobby(params.id, userId, idempotencyKey);
  }

  @Post(':id/leave')
  @HttpCode(HttpStatus.NO_CONTENT)
  async leaveLobby(
    @Param() params: LobbyParamsDto,
    @CurrentUserId() userId: string,
    @IdempotencyKey() idempotencyKey?: string,
  ): Promise<void> {
    return this.lobbyService.leaveLobby(params.id, userId, idempotencyKey);
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  async getLobbyStatus(
    @Param() params: LobbyParamsDto,
    @CurrentUserId() userId: string,
  ): Promise<LobbyStatusDto> {
    return this.lobbyService.getLobbyStatus(params.id, userId);
  }

  @Post(':id/start')
  @HttpCode(HttpStatus.OK)
  async startMatch(
    @Param() params: LobbyParamsDto,
    @CurrentUserId() userId: string,
    @IdempotencyKey() idempotencyKey?: string,
  ): Promise<MatchStartedDto> {
    return this.lobbyService.startMatch(
      params.id,
      userId,
      idempotencyKey,
      idempotencyKey,
    );
  }
}
