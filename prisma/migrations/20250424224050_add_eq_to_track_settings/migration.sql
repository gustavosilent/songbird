/*
  Warnings:

  - You are about to drop the `saved_settings` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "saved_settings";
PRAGMA foreign_keys=on;

-- CreateTable
CREATE TABLE "SavedSettings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "songVersionId" TEXT NOT NULL,
    "masterVolume" REAL NOT NULL DEFAULT 1.0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SavedSettings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SavedSettings_songVersionId_fkey" FOREIGN KEY ("songVersionId") REFERENCES "SongVersion" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TrackSettings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "savedSettingsId" TEXT NOT NULL,
    "trackId" TEXT NOT NULL,
    "volume" REAL NOT NULL DEFAULT 1.0,
    "pan" REAL NOT NULL DEFAULT 0.0,
    "isMuted" BOOLEAN NOT NULL DEFAULT false,
    "isSoloed" BOOLEAN NOT NULL DEFAULT false,
    "eqLowpassFrequency" REAL NOT NULL DEFAULT 20000.0,
    CONSTRAINT "TrackSettings_savedSettingsId_fkey" FOREIGN KEY ("savedSettingsId") REFERENCES "SavedSettings" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "SavedSettings_userId_songVersionId_key" ON "SavedSettings"("userId", "songVersionId");

-- CreateIndex
CREATE UNIQUE INDEX "TrackSettings_savedSettingsId_trackId_key" ON "TrackSettings"("savedSettingsId", "trackId");
