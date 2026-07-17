import { db } from '../../db';
import { documents } from '../../db/schema';
import { eq, and } from 'drizzle-orm';
import { z } from 'zod';
import { promises as fs } from 'fs';
import { join } from 'path';
import { v4 as uuidv4 } from 'uuid';

// ----- Zod Schemas -----
export const createDocumentSchema = z.object({
  title: z.string().min(1, 'Title required'),
  category: z.enum(['resume', 'cover_letter', 'offer_letter', 'transcript', 'other']).default('other'),
});

export type CreateDocumentInput = z.infer<typeof createDocumentSchema>;

/**
 * Lists all documents belonging to a user.
 */
export async function listDocuments(userId: string) {
  const rows = await db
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
    .orderBy(documents.createdAt);

  return rows;
}

/**
 * Retrieves a single document metadata.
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
 * Saves an uploaded file and creates a DB record.
 */
export async function createDocument(
  userId: string,
  file: File,
  input: CreateDocumentInput
) {
  // 1. Enforce size limit (10MB)
  const MAX_SIZE = 10 * 1024 * 1024;
  if (file.size > MAX_SIZE) {
    throw new Error('File size exceeds the 10MB limit.');
  }

  // 2. Enforce extension whitelist
  const allowedExtensions = ['pdf', 'docx', 'doc', 'txt', 'jpg', 'jpeg', 'png'];
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!allowedExtensions.includes(ext)) {
    throw new Error('Unsupported file format. Allowed formats: PDF, DOCX, DOC, TXT, JPG, PNG.');
  }

  // Ensure uploads folder exists
  const uploadsDir = join(process.cwd(), 'uploads');
  await fs.mkdir(uploadsDir, { recursive: true });

  const generatedFileName = `${uuidv4()}.${ext}`;
  const filePath = join(uploadsDir, generatedFileName);


  // Stream file to disk
  const arrayBuffer = await file.arrayBuffer();
  await fs.writeFile(filePath, Buffer.from(arrayBuffer));

  const [record] = await db
    .insert(documents)
    .values({
      userId,
      title: input.title,
      fileName: file.name,
      fileType: file.type,
      fileSize: file.size,
      filePath: filePath,
      category: input.category,
    })
    .returning();

  return record;
}

/**
 * Deletes a document and its file from storage.
 */
export async function deleteDocument(userId: string, docId: string) {
  const doc = await getDocumentMeta(userId, docId);
  if (!doc) return false;

  // Remove file from disk (ignore errors)
  try {
    await fs.unlink(doc.filePath);
  } catch (_) {}

  await db
    .delete(documents)
    .where(and(eq(documents.id, docId), eq(documents.userId, userId)));

  return true;
}
