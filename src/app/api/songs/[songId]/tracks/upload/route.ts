// src/app/api/songs/[songId]/tracks/upload/route.ts
import { PrismaClient } from '@prisma/client';
import { NextResponse } from 'next/server';
import { writeFile, mkdir, unlink, readFile } from 'fs/promises';
import path from 'path';
import os from 'os';
import Busboy from 'busboy';
import { Readable } from 'stream';
import fs from 'fs'; // Need blocking fs for createWriteStream

const prisma = new PrismaClient();

export const dynamic = 'force-dynamic'; // Recommended for dynamic routes, might help with params warning

// Define the expected parameters from the URL
interface RouteParams {
  params: {
    songId: string;
  };
}

// Define types for Busboy results adapted for our use
interface ParsedFormData {
  fields: { [key: string]: string | string[] };
  files: {
    [key: string]: {
      filepath: string;
      originalFilename: string;
      mimetype: string;
      size: number;
    }[];
  };
}

// Helper function to parse multipart form data using Busboy
async function parseMultipartFormData(request: Request): Promise<ParsedFormData> {
  return new Promise((resolve, reject) => {
    const fields: { [key: string]: string | string[] } = {};
    const files: ParsedFormData['files'] = {};
    const fileWritePromises: Promise<void>[] = []; // Track promises for writing temp files

    const headers = Object.fromEntries(request.headers);

    const nodeReadableStream = Readable.fromWeb(request.body as any);

    try {
      const busboy = Busboy({ headers: headers });

      busboy.on('file', (fieldname, fileStream, filename, encoding, mimetype) => {
        console.log(
          `Busboy: File [${fieldname}]: filename=${filename}, encoding=${encoding}, mimetype=${mimetype}, typeof filename: ${typeof filename}`
        );
        // --- Fix: Ensure filename is a string for path.basename ---
        let safeFilename = 'upload'; // Default fallback
        if (typeof filename === 'string' && filename) {
          // Check if it's a non-empty string
          safeFilename = filename;
        } else if (
          filename &&
          typeof filename === 'object' &&
          typeof (filename as any).filename === 'string'
        ) {
          // Handle potential object structure if needed (less common)
          safeFilename = (filename as any).filename;
          console.warn(`Busboy: Received filename as object, extracted filename: ${safeFilename}`);
        } else {
          console.warn(
            `Busboy: Received unexpected filename type (${typeof filename}), using fallback: ${safeFilename}`,
            filename
          );
        }
        // --- End Fix ---

        // Create a temporary file to save the stream
        const tempDir = os.tmpdir();
        const uniqueTempFilename = `${path.basename(safeFilename, path.extname(safeFilename))}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}${path.extname(safeFilename) || '.tmp'}`; // Include original extension or .tmp
        const tempFilePath = path.join(tempDir, uniqueTempFilename);
        const writeStream = fs.createWriteStream(tempFilePath);

        if (!files[fieldname]) {
          files[fieldname] = [];
        }
        const fileInfoEntry = {
          filepath: tempFilePath,
          originalFilename: safeFilename, // Store the safe filename
          mimetype: mimetype,
          size: 0, // Placeholder, update on finish
        };
        (files[fieldname] as any[]).push(fileInfoEntry);

        const writePromise = new Promise<void>((writeResolve, writeReject) => {
          fileStream.pipe(writeStream);

          writeStream.on('finish', () => {
            console.log(`Busboy: Finished writing temp file: ${tempFilePath}`);
            fileInfoEntry.size = writeStream.bytesWritten; // Update size
            writeResolve();
          });

          writeStream.on('error', (err) => {
            console.error(`Busboy: Error writing temp file ${tempFilePath}:`, err);
            unlink(tempFilePath).catch((e) => console.warn('Failed to delete error temp file:', e));
            writeReject(err);
          });

          fileStream.on('error', (err) => {
            console.error(`Busboy: Error during file stream ${safeFilename}:`, err);
            writeStream.end();
            unlink(tempFilePath).catch((e) =>
              console.warn('Failed to delete stream error temp file:', e)
            );
            writeReject(err);
          });
        });
        fileWritePromises.push(writePromise);
      });

      busboy.on('field', (fieldname, val, fieldnameTruncated, valTruncated, encoding, mimetype) => {
        console.log(`Busboy: Field [${fieldname}]: value="${val}", typeof value: ${typeof val}`);
        if (fields[fieldname]) {
          if (!Array.isArray(fields[fieldname])) {
            fields[fieldname] = [fields[fieldname] as string];
          }
          (fields[fieldname] as string[]).push(val);
        } else {
          fields[fieldname] = val;
        }
      });

      busboy.on('partsLimit', () => {
        console.warn('Busboy: Parts limit reached.');
        reject(new Error('Too many parts in form data'));
      });
      busboy.on('filesLimit', () => {
        console.warn('Busboy: Files limit reached.');
        reject(new Error('Too many files'));
      });
      busboy.on('fieldsLimit', () => {
        console.warn('Busboy: Fields limit reached.');
        reject(new Error('Too many fields'));
      });

      busboy.on('finish', async () => {
        console.log('Busboy: Finished parsing form. Waiting for file writes...');
        try {
          await Promise.all(fileWritePromises);
          console.log('Busboy: All temporary file writes finished.');
          resolve({ fields, files });
        } catch (err) {
          console.error('Busboy: Error waiting for file writes:', err);
          const allTempFiles = Object.values(files)
            .flat()
            .map((f) => f.filepath);
          await Promise.all(
            allTempFiles.map((fp) =>
              unlink(fp).catch((e) =>
                console.warn('Failed to clean up temp file after write error:', e)
              )
            )
          );
          reject(err);
        }
      });

      busboy.on('error', (err) => {
        console.error('Busboy: Parsing error:', err);
        const allTempFiles = Object.values(files)
          .flat()
          .map((f) => f.filepath);
        Promise.all(
          allTempFiles.map((fp) =>
            unlink(fp).catch((e) =>
              console.warn('Failed to clean up temp file after parse error:', e)
            )
          )
        );
        reject(err);
      });

      nodeReadableStream.pipe(busboy);
    } catch (streamErr) {
      console.error('Busboy: Error setting up busboy or stream:', streamErr);
      reject(streamErr);
    }
  });
}

export async function POST(request: Request, { params }: RouteParams) {
  const { songId } = params;
  console.log(`[API Upload] Received POST request for songId: ${songId}`);

  if (!songId) {
    await prisma.$disconnect(); // Disconnect before returning
    return NextResponse.json({ message: 'Song ID is required' }, { status: 400 });
  }

  // Ensure this route is NOT cached during development or in deployment if file access matters
  request.headers.set('Cache-Control', 'no-store'); // Set header on the request? No, set on the response headers

  let createdTempFiles: string[] = [];
  const createdTrackIds: string[] = [];

  try {
    console.log('[API Upload] Starting form data parsing...');
    const { fields, files } = await parseMultipartFormData(request);
    console.log('[API Upload] Form data parsing completed.');

    createdTempFiles = Object.values(files)
      .flat()
      .map((f) => f.filepath);

    const uploadedFilesInfo = files.audioFile;
    const trackNamesField = fields.trackName;

    if (!uploadedFilesInfo || uploadedFilesInfo.length === 0) {
      console.warn("[API Upload] No files found in the request under 'audioFile'.");
      await Promise.all(
        createdTempFiles.map((fp) =>
          unlink(fp).catch((e) => console.warn('Failed to clean up temp file:', e))
        )
      );
      await prisma.$disconnect(); // Disconnect before returning
      return NextResponse.json(
        { message: 'No files uploaded or incorrect field name' },
        { status: 400 }
      );
    }

    const filesArray = uploadedFilesInfo;
    const trackNamesArray = Array.isArray(trackNamesField)
      ? trackNamesField
      : trackNamesField !== undefined
        ? [trackNamesField]
        : [];

    if (filesArray.length !== trackNamesArray.length) {
      console.warn('[API Upload] File count and track name count mismatch.');
      await Promise.all(
        createdTempFiles.map((fp) =>
          unlink(fp).catch((e) => console.warn('Failed to clean up temp file:', e))
        )
      );
      await prisma.$disconnect(); // Disconnect before returning
      return NextResponse.json(
        { message: 'Mismatch between file count and track name count' },
        { status: 400 }
      );
    }

    let songVersion = await prisma.songVersion.findFirst({
      where: {
        songId: songId,
        name: 'Version 1',
      },
    });

    if (!songVersion) {
      console.log("[API Upload] No 'Version 1' found, creating it.");
      try {
        songVersion = await prisma.songVersion.create({
          data: {
            songId: songId,
            name: 'Version 1',
          },
        });
        console.log('[API Upload] Created new SongVersion:', songVersion.id);
      } catch (createVersionError: any) {
        console.error('[API Upload] Error creating default SongVersion:', createVersionError);
        await Promise.all(
          createdTempFiles.map((fp) =>
            unlink(fp).catch((e) => console.warn('Failed to clean up temp file:', e))
          )
        );
        if (createVersionError.code === 'P2003') {
          await prisma.$disconnect();
          return NextResponse.json(
            { message: 'Song not found or invalid Song ID provided' },
            { status: 404 }
          );
        }
        await prisma.$disconnect();
        return NextResponse.json(
          { message: 'Failed to create default song version', error: createVersionError.message },
          { status: 500 }
        );
      }
    } else {
      console.log("[API Upload] Found existing 'Version 1':", songVersion.id);
    }

    const uploadResults: {
      fileName: string;
      trackName: string;
      success: boolean;
      fileUrl?: string;
      trackId?: string;
      error?: string;
    }[] = [];

    const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'songs', songId, 'tracks');
    console.log('[API Upload] Target upload directory:', uploadDir);

    await mkdir(uploadDir, { recursive: true });
    console.log('[API Upload] Ensured upload directory exists.');

    for (let i = 0; i < filesArray.length; i++) {
      const fileInfo = filesArray[i];
      const trackName = trackNamesArray[i]
        ? trackNamesArray[i].toString()
        : fileInfo.originalFilename || `Track ${i + 1}`;
      const originalFilename = fileInfo.originalFilename;
      const fileExtension = path.extname(originalFilename);
      const uniqueFilename = `${path.basename(originalFilename, fileExtension)}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}${fileExtension || '.bin'}`; // Use original extension or .bin fallback
      const targetPath = path.join(uploadDir, uniqueFilename);
      const relativePublicPath = `/uploads/songs/${songId}/tracks/${uniqueFilename}`;

      console.log(
        `[API Upload] Processing file: ${originalFilename}, intended track name: ${trackName}`
      );
      console.log(`[API Upload] Saving to: ${targetPath} from temp: ${fileInfo.filepath}`);

      try {
        if (!fileInfo.filepath) {
          console.warn(
            `[API Upload] File ${originalFilename} has no temporary filepath. Skipping.`
          );
          uploadResults.push({
            fileName: originalFilename,
            trackName: trackName,
            success: false,
            error: 'Temporary file path missing',
          });
          continue; // Skip to the next file
        }
        const fileContent = await readFile(fileInfo.filepath);

        await writeFile(targetPath, fileContent);
        console.log(`[API Upload] Successfully saved file: ${targetPath}`);

        try {
          await unlink(fileInfo.filepath);
          console.log(`[API Upload] Successfully deleted temporary file: ${fileInfo.filepath}`);
        } catch (tempUnlinkError) {
          console.warn(
            `[API Upload] Failed to delete temporary file ${fileInfo.filepath}:`,
            tempUnlinkError
          );
        }

        const newTrack = await prisma.track.create({
          data: {
            name: trackName,
            fileUrl: relativePublicPath,
            mimeType: fileInfo.mimetype,
            size: fileInfo.size,
            songVersionId: songVersion.id,
          },
        });
        console.log(`[API Upload] Created Track record: ${newTrack.id}`);
        createdTrackIds.push(newTrack.id);

        uploadResults.push({
          fileName: originalFilename,
          trackName: trackName,
          success: true,
          fileUrl: relativePublicPath,
          trackId: newTrack.id,
        });
      } catch (uploadError: any) {
        console.error(`[API Upload] Error processing file ${originalFilename}:`, uploadError);
        uploadResults.push({
          fileName: originalFilename,
          trackName: trackName,
          success: false,
          error: uploadError.message || 'Failed to save or record track',
        });
      }
    }

    // --- Final Cleanup of any leftover temp files ---
    await Promise.all(
      createdTempFiles.map((fp) =>
        unlink(fp).catch((e) => console.warn('Failed to clean up temp file:', e))
      )
    );
    console.log('[API Upload] Final temporary file cleanup attempted.');
    // --- End Final Cleanup ---

    // Disconnect Prisma client on success or partial success
    await prisma.$disconnect();

    const allSuccessful = uploadResults.every((result) => result.success);

    if (allSuccessful) {
      return NextResponse.json(
        { message: 'All tracks uploaded successfully', results: uploadResults },
        { status: 200 }
      );
    } else if (uploadResults.some((result) => result.success)) {
      const failedCount = uploadResults.filter((result) => !result.success).length;
      return NextResponse.json(
        {
          message: `Uploaded ${uploadResults.length - failedCount}/${uploadResults.length} tracks successfully.`,
          results: uploadResults,
        },
        { status: 207 }
      );
    } else {
      // If all failed, should we delete the song metadata created in the first step?
      // For now, we don't, but it's something to consider for UX.
      return NextResponse.json(
        { message: 'All track uploads failed.', results: uploadResults },
        { status: 500 }
      );
    }
  } catch (error: any) {
    console.error('Overall file upload error (outside Busboy parse):', error);

    // --- Error Handling & Cleanup ---
    await Promise.all(
      createdTempFiles.map((fp) =>
        unlink(fp).catch((e) => console.warn('Failed to clean up temp file:', e))
      )
    );
    console.log('[API Upload] Temporary file cleanup after overall error attempted.');

    if (createdTrackIds.length > 0) {
      console.log(
        `[API Upload] Attempting to delete ${createdTrackIds.length} created track records due to overall error.`
      );
      try {
        await prisma.track.deleteMany({
          where: {
            id: { in: createdTrackIds },
          },
        });
        console.log('[API Upload] Successfully deleted created track records.');
      } catch (dbCleanupError) {
        console.error(
          '[API Upload] Failed to cleanup created track records from DB:',
          dbCleanupError
        );
      }
    }

    await prisma.$disconnect();

    return NextResponse.json(
      { message: 'Failed to process file upload', error: error.message },
      { status: 500 }
    );
  }
}
