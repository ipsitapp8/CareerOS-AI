import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../../db';
import { users, profiles } from '../../../../../db/schema';
import { eq } from 'drizzle-orm';
import bcrypt from 'bcrypt';
import { z } from 'zod';

const signupSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters long'),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = signupSchema.safeParse(body);
    
    if (!parsed.success) {
      return NextResponse.json(
        { 
          error: { 
            code: 'VALIDATION_FAILED', 
            message: parsed.error.issues[0].message 
          } 
        },
        { status: 400 }
      );
    }

    const { email, password } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();

    // Check if user already exists
    const [existingUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existingUser) {
      return NextResponse.json(
        { 
          error: { 
            code: 'USER_ALREADY_EXISTS', 
            message: 'Email is already registered' 
          } 
        },
        { status: 400 }
      );
    }

    // Hash password
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);
    
    // Default name from email prefix
    const defaultName = normalizedEmail.split('@')[0];

    // Transaction to insert user and profile
    const newUser = await db.transaction(async (tx) => {
      const [insertedUser] = await tx
        .insert(users)
        .values({
          email: normalizedEmail,
          passwordHash,
        })
        .returning({
          id: users.id,
          email: users.email,
        });

      await tx.insert(profiles).values({
        id: insertedUser.id,
        fullName: defaultName.charAt(0).toUpperCase() + defaultName.slice(1),
        experienceLevel: 'entry',
        skills: [],
      });

      return insertedUser;
    });

    return NextResponse.json(
      { 
        user: { 
          id: newUser.id, 
          email: newUser.email 
        } 
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Signup error:', error);
    return NextResponse.json(
      { 
        error: { 
          code: 'INTERNAL_SERVER_ERROR', 
          message: 'An unexpected error occurred during signup' 
        } 
      },
      { status: 500 }
    );
  }
}
