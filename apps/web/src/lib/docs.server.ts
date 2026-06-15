import { google } from 'googleapis'
import { getAuthenticatedClient, isAuthenticated } from './gmail.server.ts'
import { getWorkspaceFolderIds } from './drive-workspace.server.ts'

export function extractDocId(url: string): string | null {
  const match = url.match(/\/document\/d\/([a-zA-Z0-9_-]+)/)
  return match?.[1] ?? null
}

export async function importGoogleDoc(docUrl: string): Promise<{
  pdfBase64: string
  plainText: string
  title: string
}> {
  if (!isAuthenticated()) {
    throw new Error('Google account not connected. Please connect in Settings.')
  }

  const docId = extractDocId(docUrl)
  if (!docId) {
    throw new Error('Invalid Google Docs URL. Expected: docs.google.com/document/d/...')
  }

  const auth = getAuthenticatedClient()
  const drive = google.drive({ version: 'v3', auth })

  // Get document title
  const fileMeta = await drive.files.get({ fileId: docId, fields: 'name' }).catch(() => {
    throw new Error('Cannot access this document. Make sure it\'s in your Google Drive or shared with you.')
  })
  const title = fileMeta.data.name ?? 'resume'

  // Export as plain text
  const textRes = await drive.files.export({ fileId: docId, mimeType: 'text/plain' })
  const plainText = (typeof textRes.data === 'string' ? textRes.data : String(textRes.data)).trim()

  // Export as PDF
  const pdfRes = await drive.files.export(
    { fileId: docId, mimeType: 'application/pdf' },
    { responseType: 'arraybuffer' },
  )
  const pdfBase64 = Buffer.from(pdfRes.data as ArrayBuffer).toString('base64')

  return { pdfBase64, plainText, title }
}

const RESUME_FOLDER_NAME = 'Job App Bot - Resumes'

async function findOrCreateFolder(drive: ReturnType<typeof google.drive>, folderName: string): Promise<string> {
  // Search for existing folder
  const res = await drive.files.list({
    q: `name='${folderName}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
    fields: 'files(id)',
    spaces: 'drive',
  })

  if (res.data.files && res.data.files.length > 0) {
    return res.data.files[0].id!
  }

  // Create the folder
  const folder = await drive.files.create({
    requestBody: {
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
    },
    fields: 'id',
  })

  return folder.data.id!
}

const COMMON_SECTION_HEADERS = new Set([
  'work experience', 'experience', 'education', 'skills', 'technical skills',
  'profile summary', 'professional summary', 'summary', 'objective',
  'about me', 'about', 'projects', 'publications', 'languages',
  'certifications', 'references', 'interests', 'achievements', 'awards',
  'volunteer', 'activities', 'honors', 'profile', 'overview',
  'visa & relocation status', 'visa and relocation status', 'relocation',
])

function isResumeHeader(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed) return false
  if (/^#{1,2}\s/.test(trimmed)) return true
  if (/^[A-Z][A-Z\s&\/\-]{2,}$/.test(trimmed) && trimmed.length < 50) return true
  // Title Case known resume sections (with optional trailing colon)
  const normalized = trimmed.toLowerCase().replace(/[:\s]+$/, '')
  return COMMON_SECTION_HEADERS.has(normalized)
}

// Google Docs API structural element type (simplified)
type SchemaEl = {
  startIndex?: number | null
  endIndex?: number | null
  paragraph?: {
    elements?: Array<{ textRun?: { content?: string | null } }>
  }
  table?: {
    tableRows?: Array<{
      tableCells?: Array<{
        startIndex?: number | null
        endIndex?: number | null
        content?: SchemaEl[]
      }>
    }>
  }
}

/**
 * Walk the document body looking for a table cell whose text contains `searchText`.
 * Returns { contentStart, contentEnd } where contentEnd is one before the final \n
 * (safe to deleteContentRange without crossing the cell boundary).
 */
function findCellWithText(
  elements: SchemaEl[],
  searchText: string,
): { contentStart: number; contentEnd: number } | null {
  for (const el of elements) {
    if (el.table) {
      for (const row of el.table.tableRows ?? []) {
        for (const cell of row.tableCells ?? []) {
          const cellEls = cell.content ?? []
          const cellText = cellEls
            .flatMap((ce) => ce.paragraph?.elements ?? [])
            .map((e) => e.textRun?.content ?? '')
            .join('')
          if (cellText.includes(searchText)) {
            const first = cellEls[0]
            const last = cellEls[cellEls.length - 1]
            const contentStart = first?.startIndex ?? null
            const contentEnd = (last?.endIndex ?? null)
            if (contentStart == null || contentEnd == null) return null
            // endIndex is exclusive; keep the last \n so the cell stays valid
            return { contentStart, contentEnd: contentEnd - 1 }
          }
          // Recurse into nested tables
          const nested = findCellWithText(cellEls, searchText)
          if (nested) return nested
        }
      }
    }
  }
  return null
}

/** Extract the portion of generated text starting from the first right-column section header. */
function extractRightColumnContent(text: string): string {
  const markers = ['profile summary', 'professional summary', 'work experience', 'experience', 'summary']
  const lines = text.split('\n')
  for (const marker of markers) {
    const idx = lines.findIndex((l) => l.trim().toLowerCase().replace(/:$/, '').startsWith(marker))
    if (idx >= 0) return lines.slice(idx).join('\n')
  }
  return text
}

/**
 * Build batchUpdate requests to insert resume content with rich formatting.
 * - First non-empty line → HEADING_1, centered, bold (candidate name)
 * - Known section headers (ALL-CAPS, ##, or title-case) → HEADING_2, bold
 * - Lines starting with - or • → normal text (bullet prefix kept as-is)
 * - Everything else → NORMAL_TEXT
 */
function buildResumeInsertRequests(content: string, startIndex = 1): Array<Record<string, unknown>> {
  const lines = content.split('\n')
  const requests: Array<Record<string, unknown>> = []
  let index = startIndex
  let nameApplied = false

  for (const line of lines) {
    const text = line + '\n'
    requests.push({ insertText: { location: { index }, text } })

    const trimmed = line.trim()

    if (trimmed) {
      if (!nameApplied) {
        nameApplied = true
        if (!isResumeHeader(trimmed)) {
          // First non-empty line is the candidate name (full-doc insertion)
          requests.push({
            updateParagraphStyle: {
              range: { startIndex: index, endIndex: index + text.length },
              paragraphStyle: { namedStyleType: 'HEADING_1', alignment: 'START' },
              fields: 'namedStyleType,alignment',
            },
          })
          requests.push({
            updateTextStyle: {
              range: { startIndex: index, endIndex: index + trimmed.length },
              textStyle: { bold: true },
              fields: 'bold',
            },
          })
        }
        // fall through to section-header check below if it IS a header
      }
      if (isResumeHeader(trimmed)) {
        const cleanLine = trimmed.replace(/^#{1,2}\s*/, '').replace(/:$/, '')
        requests.push({
          updateParagraphStyle: {
            range: { startIndex: index, endIndex: index + text.length },
            paragraphStyle: { namedStyleType: 'HEADING_2' },
            fields: 'namedStyleType',
          },
        })
        if (cleanLine.length > 0) {
          requests.push({
            updateTextStyle: {
              range: { startIndex: index, endIndex: index + cleanLine.length },
              textStyle: { bold: true },
              fields: 'bold',
            },
          })
        }
      }
    }

    index += text.length
  }

  return requests
}

export async function createResumeDoc(
  title: string,
  content: string,
  templateDocId?: string,
): Promise<{ docId: string; docUrl: string }> {
  if (!isAuthenticated()) {
    throw new Error('Google account not connected. Please connect in Settings.')
  }

  const auth = getAuthenticatedClient()
  const docs = google.docs({ version: 'v1', auth })
  const drive = google.drive({ version: 'v3', auth })

  let docId: string
  let removePreviousParents = false

  if (templateDocId) {
    // Copy the original resume doc — preserves header, photo, left column, fonts, margins
    const copy = await drive.files.copy({
      fileId: templateDocId,
      requestBody: { name: title },
      fields: 'id',
    })
    docId = copy.data.id!
    removePreviousParents = true

    // Find the table cell that contains "Profile Summary" (the right column)
    const docData = await docs.documents.get({ documentId: docId })
    const bodyContent = (docData.data.body?.content ?? []) as SchemaEl[]

    const RIGHT_COLUMN_MARKERS = ['Profile Summary', 'Work Experience', 'Professional Summary', 'Summary']
    let rightCell: { contentStart: number; contentEnd: number } | null = null
    for (const marker of RIGHT_COLUMN_MARKERS) {
      rightCell = findCellWithText(bodyContent, marker)
      if (rightCell) {
        console.log(`[createResumeDoc] Found right-column cell via "${marker}" at indices ${rightCell.contentStart}..${rightCell.contentEnd}`)
        break
      }
    }

    if (rightCell && rightCell.contentEnd > rightCell.contentStart) {
      // Delete only the right column cell's content (header, left col, photo preserved)
      await docs.documents.batchUpdate({
        documentId: docId,
        requestBody: {
          requests: [{ deleteContentRange: { range: { startIndex: rightCell.contentStart, endIndex: rightCell.contentEnd } } }],
        },
      })
      // Insert the professional portion of the generated text into the now-empty right cell
      const rightContent = extractRightColumnContent(content)
      const insertRequests = buildResumeInsertRequests(rightContent, rightCell.contentStart)
      if (insertRequests.length > 0) {
        await docs.documents.batchUpdate({
          documentId: docId,
          requestBody: { requests: insertRequests },
        })
      }
    } else {
      // Fallback: clear full body and reinsert (e.g. single-column template)
      console.log('[createResumeDoc] No right-column cell found — falling back to full replace')
      const lastEl = bodyContent[bodyContent.length - 1]
      const endIndex = lastEl?.endIndex ?? 2
      if (endIndex > 2) {
        await docs.documents.batchUpdate({
          documentId: docId,
          requestBody: { requests: [{ deleteContentRange: { range: { startIndex: 1, endIndex: endIndex - 1 } } }] },
        })
      }
      const insertRequests = buildResumeInsertRequests(content)
      if (insertRequests.length > 0) {
        await docs.documents.batchUpdate({
          documentId: docId,
          requestBody: { requests: insertRequests },
        })
      }
    }
  } else {
    const doc = await docs.documents.create({ requestBody: { title } })
    docId = doc.data.documentId!
    const insertRequests = buildResumeInsertRequests(content)
    if (insertRequests.length > 0) {
      await docs.documents.batchUpdate({
        documentId: docId,
        requestBody: { requests: insertRequests },
      })
    }
  }

  const docUrl = `https://docs.google.com/document/d/${docId}`

  // Move to the resumes workspace folder
  const workspace = getWorkspaceFolderIds()
  const folderId = workspace?.resumes ?? await findOrCreateFolder(drive, RESUME_FOLDER_NAME)

  if (removePreviousParents) {
    const file = await drive.files.get({ fileId: docId, fields: 'parents' })
    const currentParents = (file.data.parents ?? []).join(',')
    await drive.files.update({
      fileId: docId,
      removeParents: currentParents || undefined,
      addParents: folderId,
      fields: 'id',
    })
  } else {
    await drive.files.update({ fileId: docId, addParents: folderId, fields: 'id' })
  }

  return { docId, docUrl }
}

const COVER_LETTER_FOLDER_NAME = 'Job App Bot - Cover Letters'

export async function createCoverLetterDoc(
  title: string,
  content: string,
): Promise<{ docId: string; docUrl: string }> {
  if (!isAuthenticated()) {
    throw new Error('Google account not connected. Please connect in Settings.')
  }

  const auth = getAuthenticatedClient()
  const docs = google.docs({ version: 'v1', auth })
  const drive = google.drive({ version: 'v3', auth })

  const doc = await docs.documents.create({
    requestBody: { title },
  })

  const docId = doc.data.documentId!
  const docUrl = `https://docs.google.com/document/d/${docId}`

  // Insert content with basic formatting
  const lines = content.split('\n')
  const requests: Array<Record<string, unknown>> = []
  let index = 1

  for (const line of lines) {
    const text = line + '\n'
    requests.push({
      insertText: { location: { index }, text },
    })

    // Bold salutation lines (Dear..., Hi...)
    const isSalutation = /^(Dear|Hi|Hello|To Whom)/i.test(line.trim())
    if (isSalutation) {
      requests.push({
        updateTextStyle: {
          range: { startIndex: index, endIndex: index + text.length },
          textStyle: { bold: true },
          fields: 'bold',
        },
      })
    }

    index += text.length
  }

  if (requests.length > 0) {
    await docs.documents.batchUpdate({
      documentId: docId,
      requestBody: { requests },
    })
  }

  // Move to the Generated subfolder (prefer workspace subfolder)
  const workspace = getWorkspaceFolderIds()
  const folderId = workspace?.coverLetterGenerated ?? workspace?.coverLetters ?? await findOrCreateFolder(drive, COVER_LETTER_FOLDER_NAME)
  await drive.files.update({
    fileId: docId,
    addParents: folderId,
    fields: 'id',
  })

  return { docId, docUrl }
}

export async function createSampleDoc(
  title: string,
  content: string,
): Promise<{ docId: string; docUrl: string }> {
  if (!isAuthenticated()) {
    throw new Error('Google account not connected. Please connect in Settings.')
  }

  const auth = getAuthenticatedClient()
  const docs = google.docs({ version: 'v1', auth })
  const drive = google.drive({ version: 'v3', auth })

  const doc = await docs.documents.create({
    requestBody: { title },
  })

  const docId = doc.data.documentId!
  const docUrl = `https://docs.google.com/document/d/${docId}`

  // Insert content
  if (content.trim()) {
    await docs.documents.batchUpdate({
      documentId: docId,
      requestBody: {
        requests: [{ insertText: { location: { index: 1 }, text: content } }],
      },
    })
  }

  // Move to the Samples subfolder
  const workspace = getWorkspaceFolderIds()
  const folderId = workspace?.coverLetterSamples ?? workspace?.coverLetters ?? await findOrCreateFolder(drive, COVER_LETTER_FOLDER_NAME)
  await drive.files.update({
    fileId: docId,
    addParents: folderId,
    fields: 'id',
  })

  return { docId, docUrl }
}

export async function exportDocAsPdf(docId: string): Promise<string> {
  if (!isAuthenticated()) {
    throw new Error('Google account not connected. Please connect in Settings.')
  }

  const auth = getAuthenticatedClient()
  const drive = google.drive({ version: 'v3', auth })

  const res = await drive.files.export(
    { fileId: docId, mimeType: 'application/pdf' },
    { responseType: 'arraybuffer' },
  )

  return Buffer.from(res.data as ArrayBuffer).toString('base64')
}
