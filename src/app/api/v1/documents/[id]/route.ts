import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession, unauthorizedResponse } from '@/services/auth/helpers';
import { deleteDocument, getDocumentMeta } from '@/services/tracker/document';
import { eq, and } from 'drizzle-orm';
import { documents } from '@/db/schema';
import { createReadStream } from 'fs';
import { join } from 'path';
import { Readable } from 'stream';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const { id } = await params;
  const doc = await getDocumentMeta(session.userId, id);
  if (!doc) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Document not found' } }, { status: 404 });
  }

  const filePath = doc.filePath;
  // Stream file
  const stream = createReadStream(filePath);
  const response = new NextResponse(Readable.toWeb(stream) as any, {
    status: 200,
    headers: {
      'Content-Type': doc.fileType,
      'Content-Disposition': `attachment; filename="${doc.fileName}"`,
    },
  });
  return response;
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const { id } = await params;
  const success = await deleteDocument(session.userId, id);
  if (!success) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Document not found' } }, { status: 404 });
  }
  return new NextResponse(null, { status: 204 });
}
