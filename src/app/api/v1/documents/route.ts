import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/services/auth/helpers';
import { listDocuments, createDocument, createDocumentSchema } from '@/services/tracker/document';
import {
  errorResponse,
  handleRouteError,
  unauthorizedResponse,
  validationResponse,
} from '@/lib/errors';

export async function GET() {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const docs = await listDocuments(session.userId);
    return NextResponse.json({ documents: docs });
  } catch (error) {
    return handleRouteError('GET /documents', error);
  }
}

export async function POST(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const formData = await req.formData();
    const file = formData.get('file');
    const title = formData.get('title');
    const category = formData.get('category');

    if (!(file instanceof File)) {
      return errorResponse('VALIDATION_FAILED', 'File is required');
    }

    const parsed = createDocumentSchema.safeParse({
      title: typeof title === 'string' ? title : '',
      category: typeof category === 'string' && category ? category : undefined,
    });
    if (!parsed.success) return validationResponse(parsed.error);

    const doc = await createDocument(session.userId, file, parsed.data);
    return NextResponse.json({ document: doc }, { status: 201 });
  } catch (error) {
    return handleRouteError('POST /documents', error);
  }
}
