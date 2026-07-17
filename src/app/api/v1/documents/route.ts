import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession, unauthorizedResponse } from '../../../../services/auth/helpers';
import { listDocuments, createDocument, createDocumentSchema } from '@/services/tracker/document';
import { z } from 'zod';

export async function GET(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const docs = await listDocuments(session.userId);
    return NextResponse.json({ documents: docs });
  } catch (error) {
    console.error('GET /documents error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to fetch documents' } },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const formData = await req.formData();
    const file = formData.get('file') as unknown as File;
    const title = formData.get('title') as string;
    const category = formData.get('category') as string;

    const parsed = createDocumentSchema.safeParse({ title, category });
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_FAILED', message: parsed.error.issues[0].message } },
        { status: 400 }
      );
    }

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_FAILED', message: 'File is required' } },
        { status: 400 }
      );
    }

    const doc = await createDocument(session.userId, file, parsed.data);
    return NextResponse.json({ document: doc }, { status: 201 });
  } catch (error: any) {
    console.error('POST /documents error:', error);
    const msg = error?.message || 'Failed to upload document';
    const isValidationErr = msg.includes('limit') || msg.includes('format') || msg.includes('required') || msg.includes('Title');
    return NextResponse.json(
      { error: { code: isValidationErr ? 'VALIDATION_FAILED' : 'INTERNAL_SERVER_ERROR', message: msg } },
      { status: isValidationErr ? 400 : 500 }
    );
  }
}

