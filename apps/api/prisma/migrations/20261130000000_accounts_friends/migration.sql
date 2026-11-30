-- Accounts: unique username, reported level/streak, sync code + progress snapshot, friends.
ALTER TABLE "Player" ADD COLUMN "username" VARCHAR(20);
ALTER TABLE "Player" ADD COLUMN "xp" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Player" ADD COLUMN "streak" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Player" ADD COLUMN "bestStreak" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Player" ADD COLUMN "syncCode" VARCHAR(16);
ALTER TABLE "Player" ADD COLUMN "progress" JSONB;

CREATE UNIQUE INDEX "Player_username_key" ON "Player"("username");
CREATE UNIQUE INDEX "Player_syncCode_key" ON "Player"("syncCode");
CREATE INDEX "Player_xp_idx" ON "Player"("xp");
CREATE INDEX "Player_bestStreak_idx" ON "Player"("bestStreak");

CREATE TABLE "Friend" (
    "playerId" UUID NOT NULL,
    "friendId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Friend_pkey" PRIMARY KEY ("playerId","friendId")
);
CREATE INDEX "Friend_friendId_idx" ON "Friend"("friendId");
ALTER TABLE "Friend" ADD CONSTRAINT "Friend_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Friend" ADD CONSTRAINT "Friend_friendId_fkey" FOREIGN KEY ("friendId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;
