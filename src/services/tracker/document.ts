import { db } from '../../db';
import { documents } from '../../db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { z } from 'zod';
import { promises as fs } from 'fs';
import { basename, join } from 'path';
import { randomUUID } from 'crypto';
import { AppError } from '../../lib/errors';

// ----- Zod Schemas -----
export const createDocumentSchema = z.object({
  title: z.string().trim().min(1, 'Title required').max(255, 'Title must be 255 characters or fewer'),
  category: z
    .enum(['resume', 'cover_letter', 'offer_letter', 'transcript', 'other'])
    .default('other'),
});

export type CreateDocumentInput = z.infer<typeof createDocumentSchema>;

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10MB

/**
 * Extensions we accept, each mapped to the single content type we will serve it back as.
 * The browser-supplied `file.type` is never trusted for storage or playback — an attacker
 * could claim `text/html` on a `.png` and turn a download into a stored XSS.
 */
const ALLOWED_UPLOADS: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

export const ALLOWED_UPLOAD_EXTENSIONS = Object.keys(ALLOWED_UPLOADS);

/** Absolute path of the directory that backs document storage. */
export function uploadsDir() {
  return join(process.cwd(), 'uploads');
}

/**
 * Resolves a stored `filePath` to an absolute path inside the uploads directory.
 *
 * Only the basename is ever used, so a stored value can never escape the uploads
 * directory, and rows written by older builds (which stored absolute paths) still
 * resolve correctly.
 */
export function resolveStoredPath(storedPath: string) {
  return join(uploadsDir(), basename(storedPath));
}

/**
 * Lists all documents belonging to a user, newest first.
 */
export async function listDocuments(userId: string) {
  return db
    .select({
      id: documents.id,
      title: documents.title,
      fileName: documents.fileName,
      fileType: documents.fileType,
      fileSize: documents.fileSize,
      category: documents.category,
      createdAt: documents.createdAt,
      updatedAt: documents.updatedAt,
    })
    .from(documents)
    .where(eq(documents.userId, userId))
    .orderBy(desc(documents.createdAt));
}

/**
 * Retrieves a single document's metadata, scoped to its owner.
 */
export async function getDocumentMeta(userId: string, docId: string) {
  const [doc] = await db
    .select()
    .from(documents)
    .where(and(eq(documents.id, docId), eq(documents.userId, userId)))
    .limit(1);
  return doc ?? null;
}

/**
 * Saves an uploaded file to disk and creates the matching DB record.
 */
export async function createDocument(
  userId: string,
  file: File,
  input: CreateDocumentInput
) {
  if (file.size === 0) {
    throw new AppError('VALIDATION_FAILED', 'The uploaded file is empty.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new AppError('PAYLOAD_TOO_LARGE', 'File size exceeds the 10MB limit.');
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const contentType = ALLOWED_UPLOADS[ext];
  if (!contentType) {
    throw new AppError(
      'UNSUPPORTED_MEDIA_TYPE',
      'Unsupported file format. Allowed formats: PDF, DOCX, DOC, TXT, JPG, PNG.'
    );
  }

  const dir = uploadsDir();
  await fs.mkdir(dir, { recursive: true });

  // The stored name is server-generated; the user's original name is kept as metadata only.
  const storedFileName = `${randomUUID()}.${ext}`;
  const arrayBuffer = await file.arrayBuffer();
  await fs.writeFile(join(dir, storedFileName), Buffer.from(arrayBuffer));

  try {
    const [record] = await db
      .insert(documents)
      .values({
        userId,
        title: input.title,
        fileName: sanitizeFileName(file.name),
        fileType: contentType,
        fileSize: file.size,
        filePath: storedFileName,
        category: input.category,
      })
      .returning();

    return record;
  } catch (error) {
    // Don't leave an orphaned blob on disk if the insert fails.
    await fs.unlink(join(dir, storedFileName)).catch(() => {});
    throw error;
  }
}

/**
 * Deletes a document record and its backing file.
 */
export async function deleteDocument(userId: string, docId: string) {
  const doc = await getDocumentMeta(userId, docId);
  if (!doc) return false;

  await db
    .delete(documents)
    .where(and(eq(documents.id, docId), eq(documents.userId, userId)));

  // Best effort: the record is already gone, so a missing blob is not an error.
  await fs.unlink(resolveStoredPath(doc.filePath)).catch(() => {});

  return true;
}

/**
 * Strips path separators and control characters from a user-supplied file name so it is
 * safe to store and to echo back in a `Content-Disposition` header.
 */
export function sanitizeFileName(name: string) {
  const withoutPath = basename(name.replace(/\\/g, '/'));
  const cleaned = withoutPath.replace(/[\x00-\x1f\x7f"]/g, '').trim();
  return cleaned.slice(0, 255) || 'document';
}
