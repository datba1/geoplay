import { Body, Controller, Delete, Get, Header, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CACHE } from '../cache';
import { PlayersService } from './players.service';
import { StatsDto, SyncRestoreDto, SyncUploadDto, UpdateProfileDto, UsernameDto } from './players.dto';

const uuid = new ParseUUIDPipe();

@Controller()
export class PlayersController {
  constructor(private readonly players: PlayersService) {}

  @Get('players/username-check')
  @Header('Cache-Control', CACHE.none)
  check(@Query() q: UsernameDto, @Query('playerId') playerId?: string) {
    return this.players.usernameAvailable(q.username, playerId);
  }

  @Get('players/:id')
  @Header('Cache-Control', CACHE.none)
  me(@Param('id', uuid) id: string) {
    return this.players.me(id);
  }

  /** Display name and/or username. (Older clients send only { nickname }.) */
  @Put('players/:id')
  @Header('Cache-Control', CACHE.none)
  update(@Param('id', uuid) id: string, @Body() dto: UpdateProfileDto) {
    return this.players.updateProfile(id, dto);
  }

  @Put('players/:id/stats')
  @Header('Cache-Control', CACHE.none)
  stats(@Param('id', uuid) id: string, @Body() dto: StatsDto) {
    return this.players.reportStats(id, dto);
  }

  @Get('players/:id/friends')
  @Header('Cache-Control', CACHE.none)
  friends(@Param('id', uuid) id: string) {
    return this.players.friends(id);
  }

  @Post('players/:id/friends')
  @Header('Cache-Control', CACHE.none)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  addFriend(@Param('id', uuid) id: string, @Body() dto: UsernameDto) {
    return this.players.addFriend(id, dto.username);
  }

  @Delete('players/:id/friends/:username')
  @Header('Cache-Control', CACHE.none)
  removeFriend(@Param('id', uuid) id: string, @Param('username') username: string) {
    return this.players.removeFriend(id, username.toLowerCase());
  }

  @Post('players/:id/sync')
  @Header('Cache-Control', CACHE.none)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  upload(@Param('id', uuid) id: string, @Body() dto: SyncUploadDto) {
    return this.players.uploadSync(id, dto.progress);
  }

  @Post('players/:id/sync/rotate')
  @Header('Cache-Control', CACHE.none)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  rotate(@Param('id', uuid) id: string) {
    return this.players.rotateSync(id);
  }

  /** Strict limit: guessing codes should be pointless. */
  @Post('sync/restore')
  @Header('Cache-Control', CACHE.none)
  @Throttle({ default: { ttl: 60_000, limit: 6 } })
  restore(@Body() dto: SyncRestoreDto) {
    return this.players.restore(dto.code);
  }
}
