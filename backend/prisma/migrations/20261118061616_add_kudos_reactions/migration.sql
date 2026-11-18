-- CreateTable
CREATE TABLE "KudosReaction" (
    "id" TEXT NOT NULL,
    "emoji" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kudosId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "KudosReaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KudosReaction_kudosId_idx" ON "KudosReaction"("kudosId");

-- CreateIndex
CREATE INDEX "KudosReaction_userId_idx" ON "KudosReaction"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "KudosReaction_kudosId_userId_emoji_key" ON "KudosReaction"("kudosId", "userId", "emoji");

-- AddForeignKey
ALTER TABLE "KudosReaction" ADD CONSTRAINT "KudosReaction_kudosId_fkey" FOREIGN KEY ("kudosId") REFERENCES "Kudos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KudosReaction" ADD CONSTRAINT "KudosReaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
