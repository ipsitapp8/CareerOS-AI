import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/services/auth/helpers';
import { deleteDocument, getDocumentMeta, resolveStoredPath } from '@/services/tracker/document';
import { handleRouteError, notFoundResponse, unauthorizedResponse } from '@/lib/errors';
import { createReadStream } from 'fs';
import { stat } from 'fs/promises';
import { Readable } from 'stream';

/** RFC 6266: an ASCII fallback plus a UTF-8 form, so non-Latin names survive the round trip. */
function contentDisposition(fileName: string) {
  const asciiFallback = fileName.replace(/[^\x20-\x7e]/g, '_');
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const { id } = await params;
    const doc = await getDocumentMeta(session.userId, id);
    if (!doc) return notFoundResponse('Document');

    const filePath = resolveStoredPath(doc.filePath);
    const stats = await stat(filePath).catch(() => null);
    if (!stats?.isFile()) return notFoundResponse('Document file');

    const stream = Readable.toWeb(createReadStream(filePath)) as ReadableStream<Uint8Array>;

    return new NextResponse(stream, {
      status: 200,
      headers: {
        'Content-Type': doc.fileType,
        'Content-Length': String(stats.size),
        'Content-Disposition': contentDisposition(doc.fileName),
        // Never let a stored file be interpreted as something other than its declared type.
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    return handleRouteError('GET /documents/[id]', error);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const { id } = await params;
    const deleted = await deleteDocument(session.userId, id);
    if (!deleted) return notFoundResponse('Document');
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return handleRouteError('DELETE /documents/[id]', error);
  }
}
