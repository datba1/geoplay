import { BadRequestException, ConflictException, Injectable, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StatsDto } from './players.dto';

/** No 0/O, 1/I/L: codes are typed by hand. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 12 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
const MAX_PROGRESS_BYTES = 96_000;

const PUBLIC = { nickname: true, username: true, xp: true, streak: true, bestStreak: true } as const;

@Injectable()
export class PlayersService {
  constructor(private readonly prisma: PrismaService) {}

  upsert(id: string, nickname: string) {
    return this.prisma.player.upsert({
      where: { id },
      create: { id, nickname },
      update: { nickname },
      select: { nickname: true, createdAt: true },
    });
  }

  async me(id: string) {
    const p = await this.prisma.player.findUnique({ where: { id }, select: { ...PUBLIC, syncCode: true } });
    if (!p) throw new NotFoundException('Player not found');
    return p;
  }

  async usernameAvailable(username: string, playerId?: string) {
    const found = await this.prisma.player.findUnique({ where: { username }, select: { id: true } });
    return { username, available: !found || found.id === playerId };
  }

  /** Display name and/or username. A new player needs a display name. */
  async updateProfile(id: string, data: { nickname?: string; username?: string }) {
    const existing = await this.prisma.player.findUnique({ where: { id }, select: { id: true } });
    if (!existing && !data.nickname) throw new BadRequestException('Choose a display name first');
    try {
      return await this.prisma.player.upsert({
        where: { id },
        create: { id, nickname: data.nickname!, username: data.username },
        update: data,
        select: PUBLIC,
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('That username is taken');
      }
      throw e;
    }
  }

  async reportStats(id: string, s: StatsDto) {
    await this.prisma.player.updateMany({
      where: { id },
      data: { xp: s.xp, streak: s.streak, bestStreak: Math.max(s.bestStreak, s.streak) },
    });
    return { ok: true };
  }

  /* ---------- friends ---------- */

  async friends(id: string) {
    const rows = await this.prisma.friend.findMany({
      where: { playerId: id },
      orderBy: { createdAt: 'asc' },
      select: { friend: { select: PUBLIC } },
    });
    return rows.map((r) => r.friend);
  }

  async addFriend(id: string, username: string) {
    const me = await this.prisma.player.findUnique({ where: { id }, select: { username: true } });
    if (!me) throw new BadRequestException('Choose a display name first');
    const friend = await this.prisma.player.findUnique({ where: { username }, select: { id: true, ...PUBLIC } });
    if (!friend) throw new NotFoundException(`No player called @${username}`);
    if (friend.id === id) throw new BadRequestException('That is you');
    const count = await this.prisma.friend.count({ where: { playerId: id } });
    if (count >= 100) throw new BadRequestException('Your friend list is full (100)');
    await this.prisma.friend.upsert({
      where: { playerId_friendId: { playerId: id, friendId: friend.id } },
      create: { playerId: id, friendId: friend.id },
      update: {},
    });
    const { id: _omit, ...pub } = friend;
    return pub;
  }

  async removeFriend(id: string, username: string) {
    const friend = await this.prisma.player.findUnique({ where: { username }, select: { id: true } });
    if (friend) await this.prisma.friend.deleteMany({ where: { playerId: id, friendId: friend.id } });
    return { ok: true };
  }

  /* ---------- sync ---------- */

  /** Saves a progress snapshot and returns the player's sync code (created on first use). */
  async uploadSync(id: string, progress: Record<string, unknown>) {
    if (Buffer.byteLength(JSON.stringify(progress)) > MAX_PROGRESS_BYTES) throw new PayloadTooLargeException('Progress is too large');
    const p = await this.prisma.player.findUnique({ where: { id }, select: { syncCode: true } });
    if (!p) throw new BadRequestException('Choose a display name first');
    for (let attempt = 0; attempt < 5; attempt++) {
      const syncCode = p.syncCode ?? newCode();
      try {
        await this.prisma.player.update({ where: { id }, data: { syncCode, progress: progress as Prisma.InputJsonValue } });
        return { code: syncCode, savedAt: new Date().toISOString() };
      } catch (e) {
        if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
      }
    }
    throw new ConflictException('Could not create a sync code, try again');
  }

  /** Makes a new code; the old one stops working. */
  async rotateSync(id: string) {
    const p = await this.prisma.player.findUnique({ where: { id }, select: { id: true } });
    if (!p) throw new BadRequestException('Choose a display name first');
    const code = newCode();
    await this.prisma.player.update({ where: { id }, data: { syncCode: code } });
    return { code };
  }

  async restore(code: string) {
    const p = await this.prisma.player.findUnique({
      where: { syncCode: code },
      select: { id: true, nickname: true, username: true, progress: true },
    });
    if (!p) throw new NotFoundException('No progress found for that code');
    return { playerId: p.id, nickname: p.nickname, username: p.username, progress: p.progress };
  }
}
