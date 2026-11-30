import { Transform, Type } from 'class-transformer';
import { NICKNAME_MESSAGE, NICKNAME_PATTERN, cleanNickname } from '../players/nickname';
import {
  IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Length, Matches, Max, Min,
} from 'class-validator';

export class SubmitScoreDto {
  @IsUUID()
  playerId: string;

  @Transform(({ value }) => cleanNickname(value))
  @IsString()
  @Length(2, 24)
  @Matches(NICKNAME_PATTERN, { message: NICKNAME_MESSAGE })
  nickname: string;

  @IsString()
  gameSlug: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  points: number;

  @IsOptional()
  @IsBoolean()
  daily?: boolean;

  @IsOptional()
  @IsObject()
  meta?: Record<string, unknown>;

  /** Total XP and streaks, for the level and streak boards. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(50_000_000)
  xp?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10_000)
  streak?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10_000)
  bestStreak?: number;
}

export class LeaderboardQueryDto {
  @IsOptional()
  @IsString()
  game?: string;

  @IsOptional()
  @IsIn(['all', 'month', 'week', 'day'])
  period: 'all' | 'month' | 'week' | 'day' = 'all';

  /** score: best per game summed · level: total XP · streak: best daily streak */
  @IsOptional()
  @IsIn(['score', 'level', 'streak'])
  board: 'score' | 'level' | 'streak' = 'score';

  /** Only the player and the people on their friend list (needs playerId). */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  friends?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @IsOptional()
  @IsUUID()
  playerId?: string;
}

export class CommunityQueryDto {
  @IsIn(['winter', 'lunar'])
  event: 'winter' | 'lunar';

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  since: string;
}
