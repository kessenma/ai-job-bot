import { createServerFn } from '@tanstack/react-start'
import { db, schema } from '@job-app-bot/db'
import { eq, desc } from 'drizzle-orm'
import { and } from 'drizzle-orm'
import { generateResume } from './llm.api.ts'
import { createResumeDoc } from './docs.server.ts'

export type GeneratedResume = typeof schema.generatedResumes.$inferSelect

export const getGeneratedResumes = createServerFn({ method: 'GET' }).handler(async () => {
  return db
    .select()
    .from(schema.generatedResumes)
    .orderBy(desc(schema.generatedResumes.createdAt))
})

export const generateAndSaveResume = createServerFn({ method: 'POST' })
  .inputValidator((data: { company: string; role: string; jobDescription?: string }) => data)
  .handler(async ({ data }) => {
    const result = await generateResume({
      data: {
        company: data.company,
        role: data.role,
        jobDescription: data.jobDescription,
      },
    })

    const [saved] = await db
      .insert(schema.generatedResumes)
      .values({
        company: data.company,
        role: data.role,
        resumeText: result.resumeText,
      })
      .returning()

    return saved
  })

export const saveResumeToDrive = createServerFn({ method: 'POST' })
  .inputValidator((data: { id: number; title: string }) => data)
  .handler(async ({ data }) => {
    const [resume] = await db
      .select()
      .from(schema.generatedResumes)
      .where(eq(schema.generatedResumes.id, data.id))
      .limit(1)

    if (!resume) throw new Error('Resume not found')
    if (!resume.resumeText) throw new Error('Resume has no content')

    // Use the primary Google Doc resume as a template to preserve formatting/fonts/margins
    const [primaryResume] = await db
      .select({ driveFileId: schema.uploads.driveFileId })
      .from(schema.uploads)
      .where(and(
        eq(schema.uploads.category, 'resume'),
        eq(schema.uploads.isPrimary, true),
        eq(schema.uploads.mimeType, 'application/vnd.google-apps.document'),
      ))
      .limit(1)

    const templateDocId = primaryResume?.driveFileId ?? undefined
    console.log('[saveResumeToDrive] templateDocId:', templateDocId ?? '(none — fresh doc)')

    const { docId, docUrl } = await createResumeDoc(data.title, resume.resumeText, templateDocId)

    await db
      .update(schema.generatedResumes)
      .set({ driveDocId: docId, driveUrl: docUrl })
      .where(eq(schema.generatedResumes.id, data.id))

    return { docId, docUrl }
  })

export const updateGeneratedResume = createServerFn({ method: 'POST' })
  .inputValidator((data: { id: number; resumeText: string }) => data)
  .handler(async ({ data }) => {
    const [updated] = await db
      .update(schema.generatedResumes)
      .set({ resumeText: data.resumeText })
      .where(eq(schema.generatedResumes.id, data.id))
      .returning()
    return updated
  })

export const deleteGeneratedResume = createServerFn({ method: 'POST' })
  .inputValidator((data: { id: number }) => data)
  .handler(async ({ data }) => {
    await db.delete(schema.generatedResumes).where(eq(schema.generatedResumes.id, data.id))
  })
