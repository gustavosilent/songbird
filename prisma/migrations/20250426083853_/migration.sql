/*
  Warnings:

  - You are about to drop the column `description` on the `SongVersion` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Track" ADD COLUMN "originalFilename" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Song" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "lyrics" TEXT,
    "bpm" INTEGER,
    "key" TEXT,
    "authors" TEXT,
    "albumId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Song_albumId_fkey" FOREIGN KEY ("albumId") REFERENCES "Album" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Song" ("albumId", "createdAt", "id", "name", "updatedAt") SELECT "albumId", "createdAt", "id", "name", "updatedAt" FROM "Song";
DROP TABLE "Song";
ALTER TABLE "new_Song" RENAME TO "Song";
CREATE UNIQUE INDEX "Song_albumId_name_key" ON "Song"("albumId", "name");
CREATE TABLE "new_SongVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "songId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SongVersion_songId_fkey" FOREIGN KEY ("songId") REFERENCES "Song" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_SongVersion" ("createdAt", "id", "name", "songId", "updatedAt") SELECT "createdAt", "id", "name", "songId", "updatedAt" FROM "SongVersion";
DROP TABLE "SongVersion";
ALTER TABLE "new_SongVersion" RENAME TO "SongVersion";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
