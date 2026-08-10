import { pgTable, uuid, varchar, text, timestamp, boolean, integer, date, pgEnum, unique, index, jsonb } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// Enums
export const pipelineStageEnum = pgEnum('pipeline_stage', ['wishlist', 'applied', 'interviewing', 'offer', 'rejected']);
export const interviewStatusEnum = pgEnum('interview_status', ['scheduled', 'completed', 'cancelled']);
export const chatSenderEnum = pgEnum('chat_sender', ['user', 'assistant']);
export const documentCategoryEnum = pgEnum('document_category', ['resume', 'cover_letter', 'offer_letter', 'transcript', 'other']);
export const mockSessionStatusEnum = pgEnum('mock_session_status', ['in_progress', 'completed', 'abandoned']);
export const mockDifficultyEnum = pgEnum('mock_difficulty', ['warmup', 'standard', 'hard']);

// Users Table
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: varchar('email', { length: 255 }).unique().notNull(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// Profiles Table
export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  fullName: varchar('full_name', { length: 255 }).notNull(),
  targetRole: varchar('target_role', { length: 255 }),
  experienceLevel: varchar('experience_level', { length: 50 }), // 'entry', 'mid', 'senior', 'lead'
  skills: text('skills').array(), // Text array for skill list
  location: varchar('location', { length: 255 }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// Companies Table
export const companies = pgTable('companies', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }).notNull(),
  website: varchar('website', { length: 255 }),
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique('unique_user_company_name').on(t.userId, t.name)
]);

// Applications Table
export const applications = pgTable('applications', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'restrict' }),
  jobTitle: varchar('job_title', { length: 255 }).notNull(),
  jobUrl: varchar('job_url', { length: 2048 }),
  salaryRange: varchar('salary_range', { length: 100 }),
  stage: pipelineStageEnum('stage').default('wishlist').notNull(),
  position: integer('position').default(0).notNull(),
  referralInfo: text('referral_info'),
  targetDate: date('target_date'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// Contacts Table
export const contacts = pgTable('contacts', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }).notNull(),
  role: varchar('role', { length: 255 }),
  email: varchar('email', { length: 255 }),
  phone: varchar('phone', { length: 50 }),
  linkedinUrl: varchar('linkedin_url', { length: 2048 }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// Resumes Table
export const resumes = pgTable('resumes', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: varchar('title', { length: 255 }).notNull(),
  content: text('content').notNull(), // Raw markdown
  isActive: boolean('is_active').default(false).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// Interviews Table
export const interviews = pgTable('interviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  applicationId: uuid('application_id').notNull().references(() => applications.id, { onDelete: 'cascade' }),
  roundName: varchar('round_name', { length: 255 }).notNull(),
  scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull(),
  interviewerNames: varchar('interviewer_names', { length: 255 }).array(),
  notes: text('notes'),
  status: interviewStatusEnum('status').default('scheduled').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// AI Analyses Table
export const aiAnalyses = pgTable('ai_analyses', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  resumeId: uuid('resume_id').notNull().references(() => resumes.id, { onDelete: 'cascade' }),
  applicationId: uuid('application_id').notNull().references(() => applications.id, { onDelete: 'cascade' }),
  matchScore: integer('match_score').notNull(),
  missingKeywords: varchar('missing_keywords', { length: 100 }).array().notNull(),
  suggestions: text('suggestions').notNull(), // Markdown formatted
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// Chat Messages Table
export const chatMessages = pgTable('chat_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  sender: chatSenderEnum('sender').notNull(),
  message: text('message').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// Documents Table
export const documents = pgTable('documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: varchar('title', { length: 255 }).notNull(),
  fileName: varchar('file_name', { length: 255 }).notNull(),
  fileType: varchar('file_type', { length: 100 }).notNull(),
  fileSize: integer('file_size').notNull(),
  filePath: varchar('file_path', { length: 2048 }).notNull(),
  category: documentCategoryEnum('category').default('other').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// Mock Interview Sessions
export const mockSessions = pgTable('mock_sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  // Optional: a session can be run against a specific application for tailored questions.
  applicationId: uuid('application_id').references(() => applications.id, { onDelete: 'set null' }),
  roleLabel: varchar('role_label', { length: 255 }).notNull(),
  difficulty: mockDifficultyEnum('difficulty').default('standard').notNull(),
  status: mockSessionStatusEnum('status').default('in_progress').notNull(),
  questionCount: integer('question_count').notNull(),
  secondsPerQuestion: integer('seconds_per_question').notNull(),
  /**
   * The questions chosen when the session started, frozen at that moment. Storing them
   * rather than re-deriving means the question bank can change without rewriting the
   * meaning of past sessions.
   */
  questions: jsonb('questions').$type<string[]>().notNull(),
  overallScore: integer('overall_score'),
  startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
}, (t) => [
  index('idx_mock_sessions_user_started').on(t.userId, t.startedAt),
]);

// Individual answers within a mock session
export const mockAnswers = pgTable('mock_answers', {
  id: uuid('id').primaryKey().defaultRandom(),
  sessionId: uuid('session_id').notNull().references(() => mockSessions.id, { onDelete: 'cascade' }),
  questionIndex: integer('question_index').notNull(),
  question: text('question').notNull(),
  answer: text('answer').notNull(),
  /** Seconds actually spent, which is what pacing feedback is based on. */
  durationSeconds: integer('duration_seconds').notNull(),
  skipped: boolean('skipped').default(false).notNull(),
  score: integer('score').notNull(),
  /** Which of Situation / Task / Action / Result the answer covered. */
  starCoverage: jsonb('star_coverage').$type<{
    situation: boolean;
    task: boolean;
    action: boolean;
    result: boolean;
  }>().notNull(),
  feedback: jsonb('feedback').$type<string[]>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  // One answer per question slot, so a double submit can't duplicate a row.
  unique('unique_session_question').on(t.sessionId, t.questionIndex),
]);

// Relations declarations (for ease of Drizzle queries)
export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(profiles, {
    fields: [users.id],
    references: [profiles.id],
  }),
  applications: many(applications),
  companies: many(companies),
  contacts: many(contacts),
  resumes: many(resumes),
  interviews: many(interviews),
  aiAnalyses: many(aiAnalyses),
  chatMessages: many(chatMessages),
  documents: many(documents),
  mockSessions: many(mockSessions),
}));

export const mockSessionsRelations = relations(mockSessions, ({ one, many }) => ({
  user: one(users, {
    fields: [mockSessions.userId],
    references: [users.id],
  }),
  application: one(applications, {
    fields: [mockSessions.applicationId],
    references: [applications.id],
  }),
  answers: many(mockAnswers),
}));

export const mockAnswersRelations = relations(mockAnswers, ({ one }) => ({
  session: one(mockSessions, {
    fields: [mockAnswers.sessionId],
    references: [mockSessions.id],
  }),
}));

export const profilesRelations = relations(profiles, ({ one }) => ({
  user: one(users, {
    fields: [profiles.id],
    references: [users.id],
  }),
}));

export const companiesRelations = relations(companies, ({ many }) => ({
  applications: many(applications),
  contacts: many(contacts),
}));

export const applicationsRelations = relations(applications, ({ one, many }) => ({
  user: one(users, {
    fields: [applications.userId],
    references: [users.id],
  }),
  company: one(companies, {
    fields: [applications.companyId],
    references: [companies.id],
  }),
  interviews: many(interviews),
  aiAnalyses: many(aiAnalyses),
}));

export const contactsRelations = relations(contacts, ({ one }) => ({
  company: one(companies, {
    fields: [contacts.companyId],
    references: [companies.id],
  }),
}));

export const resumesRelations = relations(resumes, ({ many }) => ({
  aiAnalyses: many(aiAnalyses),
}));

export const interviewsRelations = relations(interviews, ({ one }) => ({
  application: one(applications, {
    fields: [interviews.applicationId],
    references: [applications.id],
  }),
}));

export const documentsRelations = relations(documents, ({ one }) => ({
  user: one(users, {
    fields: [documents.userId],
    references: [users.id],
  }),
}));
