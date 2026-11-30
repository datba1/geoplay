import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { findGame } from '../games/games.catalog';
import { dayKey } from '../daily/day.util';
import { LeaderboardQueryDto, SubmitScoreDto } from './leaderboard.dto';

interface Row {
  id: string;
  nickname: string;
  username: string | null;
  points: bigint | number;
  rank: bigint | number;
}

@Injectable()
export class LeaderboardService {
  constructor(private readonly prisma: PrismaService) {}

  async submit(dto: SubmitScoreDto) {
    const game = findGame(dto.gameSlug);
    if (!game || !game.implemented) throw new BadRequestException('Unknown game');
    if (dto.points > game.maxPoints) throw new BadRequestException('Score out of range');

    const stats =
      dto.xp !== undefined
        ? { xp: dto.xp, streak: dto.streak ?? 0, bestStreak: Math.max(dto.bestStreak ?? 0, dto.streak ?? 0) }
        : {};
    await this.prisma.player.upsert({
      where: { id: dto.playerId },
      create: { id: dto.playerId, nickname: dto.nickname, ...stats },
      update: { nickname: dto.nickname, ...stats },
    });

    const today = dto.daily ? dayKey() : null;
    if (today) {
      // One daily entry per player, game and day: keep the best.
      const existing = await this.prisma.score.findFirst({
        where: { playerId: dto.playerId, gameSlug: game.slug, dayKey: today },
      });
      if (existing) {
        if (existing.points >= dto.points) return { saved: false, best: existing.points };
        await this.prisma.score.update({
          where: { id: existing.id },
          data: { points: dto.points, meta: dto.meta as Prisma.InputJsonValue },
        });
        return { saved: true, best: dto.points };
      }
    }

    await this.prisma.score.create({
      data: {
        playerId: dto.playerId,
        gameSlug: game.slug,
        points: dto.points,
        dayKey: today,
        meta: dto.meta as Prisma.InputJsonValue | undefined,
      },
    });
    return { saved: true, best: dto.points };
  }

  async board(q: LeaderboardQueryDto) {
    if (q.game && !findGame(q.game)) throw new BadRequestException('Unknown game');
    const friendsOnly = q.friends && q.playerId;
    const who = friendsOnly
      ? Prisma.sql`AND (p.id = ${q.playerId}::uuid OR p.id IN (SELECT f."friendId" FROM "Friend" f WHERE f."playerId" = ${q.playerId}::uuid))`
      : Prisma.empty;
    const me = q.playerId ? Prisma.sql`OR id = ${q.playerId}::uuid` : Prisma.empty;

    let rows: Row[];
    if (q.board === 'level' || q.board === 'streak') {
      // Whole-career boards: no period or game filter.
      const col = q.board === 'level' ? Prisma.sql`p.xp` : Prisma.sql`GREATEST(p."bestStreak", p.streak)`;
      rows = await this.prisma.$queryRaw<Row[]>`
        WITH totals AS (
          SELECT p.id, p.nickname, p.username, ${col} AS points, RANK() OVER (ORDER BY ${col} DESC) AS rank
          FROM "Player" p
          WHERE ${col} > 0 ${who}
        )
        SELECT id, nickname, username, points, rank FROM totals
        WHERE rank <= ${q.limit} ${me}
        ORDER BY rank ASC, nickname ASC
      `;
    } else {
      let filter = Prisma.sql`TRUE`;
      if (q.period === 'day') filter = Prisma.sql`s."dayKey" = ${dayKey()}`;
      if (q.period === 'week') filter = Prisma.sql`s."createdAt" >= ${new Date(Date.now() - 7 * 86_400_000)}`;
      if (q.period === 'month') filter = Prisma.sql`s."createdAt" >= ${new Date(Date.now() - 30 * 86_400_000)}`;
      const gameFilter = q.game ? Prisma.sql`AND s."gameSlug" = ${q.game}` : Prisma.empty;

      // Per player: best score for each game, then summed (only one game when filtered).
      rows = await this.prisma.$queryRaw<Row[]>`
        WITH best AS (
          SELECT s."playerId", s."gameSlug", MAX(s.points) AS best
          FROM "Score" s
          WHERE ${filter} ${gameFilter}
          GROUP BY s."playerId", s."gameSlug"
        ), totals AS (
          SELECT p.id, p.nickname, p.username, SUM(b.best) AS points,
                 RANK() OVER (ORDER BY SUM(b.best) DESC) AS rank
          FROM best b JOIN "Player" p ON p.id = b."playerId"
          WHERE TRUE ${who}
          GROUP BY p.id, p.nickname, p.username
        )
        SELECT id, nickname, username, points, rank FROM totals
        WHERE rank <= ${q.limit} ${me}
        ORDER BY rank ASC, nickname ASC
      `;
    }

    const entries = rows.map((r) => ({
      rank: Number(r.rank),
      nickname: r.nickname,
      username: r.username,
      points: Number(r.points),
      isMe: q.playerId ? r.id === q.playerId : false,
    }));
    return {
      game: q.game ?? null,
      period: q.period,
      board: q.board,
      entries: entries.filter((e) => e.rank <= q.limit),
      me: entries.find((e) => e.isMe) ?? null,
    };
  }

  async community(event: 'winter' | 'lunar', since: string) {
    const from = new Date(`${since}T00:00:00Z`);
    if (Number.isNaN(from.getTime())) throw new BadRequestException('Bad date');
    const [row] = await this.prisma.$queryRaw<{ plays: bigint; players: bigint }[]>`
      SELECT COUNT(*) AS plays, COUNT(DISTINCT "playerId") AS players
      FROM "Score"
      WHERE "gameSlug" LIKE ${event + '-%'} AND "createdAt" >= ${from}
    `;
    return { event, plays: Number(row?.plays ?? 0), players: Number(row?.players ?? 0) };
  }
}
