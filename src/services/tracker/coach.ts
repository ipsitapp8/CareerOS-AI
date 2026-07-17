import { db } from '../../db';
import { chatMessages, profiles, applications, companies } from '../../db/schema';
import { eq, and, asc } from 'drizzle-orm';
import { z } from 'zod';
import { env } from '../../config/env';

export const sendMessageSchema = z.object({
  message: z.string().min(1, 'Message cannot be empty'),
  isMockMode: z.boolean().optional().default(false),
  targetApplicationId: z.string().uuid().optional(),
});

export type SendMessageInput = z.infer<typeof sendMessageSchema>;

/**
 * Returns chat message logs for a user.
 */
export async function getChatHistory(userId: string) {
  return db
    .select({
      id: chatMessages.id,
      sender: chatMessages.sender,
      message: chatMessages.message,
      createdAt: chatMessages.createdAt,
    })
    .from(chatMessages)
    .where(eq(chatMessages.userId, userId))
    .orderBy(asc(chatMessages.createdAt));
}

/**
 * Sends message, interacts with OpenAI API, saves logs, and returns assistant message record.
 */
export async function sendMessageToCoach(userId: string, input: SendMessageInput) {
  // 1. Fetch User Profile
  const [profile] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.id, userId))
    .limit(1);

  // 2. Fetch User Target Application (if selected)
  let appInfo = '';
  if (input.targetApplicationId) {
    const [app] = await db
      .select({
        jobTitle: applications.jobTitle,
        companyName: companies.name,
      })
      .from(applications)
      .innerJoin(companies, eq(applications.companyId, companies.id))
      .where(and(eq(applications.id, input.targetApplicationId), eq(applications.userId, userId)))
      .limit(1);
    if (app) {
      appInfo = `Target Application: ${app.jobTitle} at ${app.companyName}`;
    }
  }

  // 3. Construct Context Prompt
  const profileContext = profile
    ? `User Profile:
- Full Name: ${profile.fullName}
- Target Role: ${profile.targetRole || 'Not Specified'}
- Experience Level: ${profile.experienceLevel || 'Not Specified'}
- Skills: ${profile.skills ? profile.skills.join(', ') : 'None'}`
    : 'User Profile: Not set up yet.';

  const systemInstructions = input.isMockMode
    ? `You are an AI Interviewer conducting a mock interview for:
${profileContext}
${appInfo}

Conduct a professional, interactive technical and behavioral mock interview. 
- Ask ONE question at a time.
- Evaluate the candidate's response when they answer, give constructive feedback, and then ask the NEXT question.
- Format your response with clear headers for Feedback (incorporating Star method pointers) and the Next Question.`
    : `You are CareerOS AI Coach, a world-class tech career mentor and recruiter.
${profileContext}
${appInfo}

Help the user with job search strategy, negotiating offers, resume advice, networking tips, and career progression. Keep answers practical, structured, and action-oriented.`;

  // 4. Save User Message in DB
  const [userMsgRecord] = await db
    .insert(chatMessages)
    .values({
      userId,
      sender: 'user',
      message: input.message,
    })
    .returning();

  // 5. Query full chat history for OpenAI context
  const fullHistory = await getChatHistory(userId);
  const formattedMessages = fullHistory.map((m) => ({
    role: m.sender === 'user' ? ('user' as const) : ('assistant' as const),
    content: m.message,
  }));

  // Append current message if not yet present in history query due to transaction boundaries
  if (!formattedMessages.some((m) => m.content === input.message)) {
    formattedMessages.push({ role: 'user', content: input.message });
  }

  // 6. Call OpenAI API or Fallback
  let responseText = '';
  const apiKey = env.OPENAI_API_KEY || process.env.OPENAI_API_KEY;

  if (apiKey) {
    try {
      const messagesPayload = [
        { role: 'system', content: systemInstructions },
        ...formattedMessages.slice(-10).map((m) => ({
          role: m.role,
          content: m.content,
        })),
      ];

      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          max_tokens: 1500,
          temperature: 0.7,
          messages: messagesPayload,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        responseText = data.choices?.[0]?.message?.content || '';
      } else {
        const errData = await res.json().catch(() => ({}));
        console.error('OpenAI API returned error:', errData);
      }
    } catch (err) {
      console.error('OpenAI API connection failed:', err);
    }
  }

  // --- Fallback Mock Responder ---
  if (!responseText) {
    if (input.isMockMode) {
      responseText = `### Feedback on your response:
Your answer was clear, but to stand out, try using the **STAR method** (Situation, Task, Action, Result). Quantify your achievements (e.g. "improved speed by 20%").

### Next Question:
Can you describe a challenging technical problem you solved recently and how you decided on the architectural tradeoffs?`;
    } else {
      responseText = `Hello! I'm your AI Career Coach. 

As a professional mentor, I recommend focus in three areas:
1. **Resume Studio Alignment**: Tailor your active resume draft specifically to your target roles.
2. **Networking outreach**: Contact at least 2 people this week in companies you want to work for.
3. **Structured Practice**: Try practicing technical behavioral interview rounds using our Interview Prep board.

What specific career questions or job search strategies would you like to discuss next?`;
    }
  }

  // 7. Save Assistant Message in DB
  const [assistantMsgRecord] = await db
    .insert(chatMessages)
    .values({
      userId,
      sender: 'assistant',
      message: responseText,
    })
    .returning();

  return assistantMsgRecord;
}

/**
 * Clears chat logs for a user (for starting fresh mock interviews or clean sessions).
 */
export async function clearChatLogs(userId: string) {
  await db
    .delete(chatMessages)
    .where(eq(chatMessages.userId, userId));
  return true;
}
