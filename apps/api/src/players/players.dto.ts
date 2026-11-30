import { IsInt, IsObject, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { NICKNAME_MESSAGE, NICKNAME_PATTERN, USERNAME_MESSAGE, USERNAME_PATTERN, cleanNickname, cleanUsername } from './nickname';

export class UpdateNicknameDto {
  @Transform(({ value }) => cleanNickname(value))
  @IsString()
  @Length(2, 24)
  @Matches(NICKNAME_PATTERN, { message: NICKNAME_MESSAGE })
  nickname: string;
}

export class UpdateProfileDto {
  /** Display name (shown on boards). */
  @IsOptional()
  @Transform(({ value }) => cleanNickname(value))
  @IsString()
  @Length(2, 24)
  @Matches(NICKNAME_PATTERN, { message: NICKNAME_MESSAGE })
  nickname?: string;

  @IsOptional()
  @Transform(({ value }) => cleanUsername(value))
  @IsString()
  @Matches(USERNAME_PATTERN, { message: USERNAME_MESSAGE })
  username?: string;
}

export class UsernameDto {
  @Transform(({ value }) => cleanUsername(value))
  @IsString()
  @Matches(USERNAME_PATTERN, { message: USERNAME_MESSAGE })
  username: string;
}

export class StatsDto {
  @Type(() => Number) @IsInt() @Min(0) @Max(50_000_000) xp: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(10_000) streak: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(10_000) bestStreak: number;
}

export class SyncUploadDto {
  @IsObject()
  progress: Record<string, unknown>;
}

export class SyncRestoreDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase().replace(/[^A-Z0-9]/g, '') : value))
  @IsString()
  @Length(12, 12, { message: 'sync code must have 12 letters and numbers' })
  code: string;
}
