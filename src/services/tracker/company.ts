import { db } from '../../db';
import { companies, contacts, applications } from '../../db/schema';
import { eq, and } from 'drizzle-orm';
import { z } from 'zod';

// --- Zod schemas ---

export const updateCompanySchema = z.object({
  website: z.string().url().max(255).optional().nullable().or(z.literal('')),
  notes: z.string().optional().nullable(),
});

export const contactSchema = z.object({
  name: z.string().min(1, 'Name is required').max(255),
  role: z.string().max(255).optional().nullable().or(z.literal('')),
  email: z.string().email('Invalid email format').optional().nullable().or(z.literal('')),
  phone: z.string().max(50).optional().nullable().or(z.literal('')),
  linkedinUrl: z.string().url('Invalid LinkedIn URL').optional().nullable().or(z.literal('')),
});

export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;
export type ContactInput = z.infer<typeof contactSchema>;

// --- Services ---

/**
 * Lists all companies created by a user.
 */
export async function getCompaniesByUser(userId: string) {
  return await db
    .select()
    .from(companies)
    .where(eq(companies.userId, userId))
    .orderBy(companies.name);
}

/**
 * Retrieves a single company joined with its contacts list and application history.
 */
export async function getCompanyById(userId: string, companyId: string) {
  const [company] = await db
    .select()
    .from(companies)
    .where(
      and(
        eq(companies.id, companyId),
        eq(companies.userId, userId)
      )
    )
    .limit(1);

  if (!company) return null;

  const companyContacts = await db
    .select()
    .from(contacts)
    .where(
      and(
        eq(contacts.companyId, companyId),
        eq(contacts.userId, userId)
      )
    )
    .orderBy(contacts.name);

  const companyApps = await db
    .select()
    .from(applications)
    .where(
      and(
        eq(applications.companyId, companyId),
        eq(applications.userId, userId)
      )
    )
    .orderBy(applications.createdAt);

  return {
    ...company,
    contacts: companyContacts,
    applications: companyApps,
  };
}

/**
 * Updates company fields (website and notes).
 */
export async function updateCompany(userId: string, companyId: string, input: UpdateCompanyInput) {
  const updateData: Record<string, unknown> = { updatedAt: new Date() };
  if (input.website !== undefined) updateData.website = input.website || null;
  if (input.notes !== undefined) updateData.notes = input.notes || null;

  const [updated] = await db
    .update(companies)
    .set(updateData)
    .where(
      and(
        eq(companies.id, companyId),
        eq(companies.userId, userId)
      )
    )
    .returning();

  return updated;
}

/**
 * Creates a networking contact linked to a company.
 */
export async function createContact(userId: string, companyId: string, input: ContactInput) {
  const [inserted] = await db
    .insert(contacts)
    .values({
      userId,
      companyId,
      name: input.name,
      role: input.role || null,
      email: input.email || null,
      phone: input.phone || null,
      linkedinUrl: input.linkedinUrl || null,
    })
    .returning();

  return inserted;
}

/**
 * Updates a contact record.
 */
export async function updateContact(userId: string, companyId: string, contactId: string, input: ContactInput) {
  const [updated] = await db
    .update(contacts)
    .set({
      name: input.name,
      role: input.role || null,
      email: input.email || null,
      phone: input.phone || null,
      linkedinUrl: input.linkedinUrl || null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(contacts.id, contactId),
        eq(contacts.companyId, companyId),
        eq(contacts.userId, userId)
      )
    )
    .returning();

  return updated;
}

/**
 * Deletes a contact record.
 */
export async function deleteContact(userId: string, companyId: string, contactId: string) {
  const [deleted] = await db
    .delete(contacts)
    .where(
      and(
        eq(contacts.id, contactId),
        eq(contacts.companyId, companyId),
        eq(contacts.userId, userId)
      )
    )
    .returning();

  return !!deleted;
}
