import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession, unauthorizedResponse } from '../../../../../../services/auth/helpers';
import { createContact, contactSchema } from '../../../../../../services/tracker/company';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const { id: companyId } = await params;

  try {
    const body = await req.json();
    const parsed = contactSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_FAILED', message: parsed.error.issues[0].message } },
        { status: 400 }
      );
    }

    const newContact = await createContact(session.userId, companyId, parsed.data);
    return NextResponse.json({ contact: newContact }, { status: 201 });
  } catch (error) {
    console.error('POST /companies/:id/contacts error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to create contact' } },
      { status: 500 }
    );
  }
}
