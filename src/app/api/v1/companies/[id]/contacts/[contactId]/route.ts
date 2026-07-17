import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession, unauthorizedResponse } from '../../../../../../../services/auth/helpers';
import { updateContact, deleteContact, contactSchema } from '../../../../../../../services/tracker/company';

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; contactId: string }> }
) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const { id: companyId, contactId } = await params;

  try {
    const body = await req.json();
    const parsed = contactSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_FAILED', message: parsed.error.issues[0].message } },
        { status: 400 }
      );
    }

    const updated = await updateContact(session.userId, companyId, contactId, parsed.data);
    if (!updated) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Contact not found' } },
        { status: 404 }
      );
    }

    return NextResponse.json({ contact: updated });
  } catch (error) {
    console.error('PUT /companies/:id/contacts/:contactId error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to update contact' } },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; contactId: string }> }
) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const { id: companyId, contactId } = await params;

  try {
    const success = await deleteContact(session.userId, companyId, contactId);
    if (!success) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Contact not found' } },
        { status: 404 }
      );
    }

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error('DELETE /companies/:id/contacts/:contactId error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to delete contact' } },
      { status: 500 }
    );
  }
}
