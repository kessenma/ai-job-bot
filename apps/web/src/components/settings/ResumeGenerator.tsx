import { useCallback, useState } from 'react'
import {
  FileText, CircleNotch, Copy, CheckCircle, ArrowSquareOut,
  Trash, CaretDown, CaretUp, GoogleDriveLogo,
  ArrowsOutSimple, ArrowsInSimple, FloppyDisk, PencilSimple, Eye,
} from '@phosphor-icons/react'
import {
  generateAndSaveResume,
  saveResumeToDrive,
  deleteGeneratedResume,
  updateGeneratedResume,
  type GeneratedResume,
} from '#/lib/resume-gen.api.ts'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '#/components/ui/dialog'

// --- Resume Viewer Modal ---
function ResumeViewerModal({
  resume,
  open,
  onOpenChange,
  onUpdate,
  onSaveToDrive,
  savingToDrive,
}: {
  resume: GeneratedResume | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onUpdate: (id: number, resumeText: string) => Promise<void>
  onSaveToDrive: (id: number, title: string) => void
  savingToDrive: number | null
}) {
  const [editing, setEditing] = useState(false)
  const [editContent, setEditContent] = useState('')
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)
  const [driveTitle, setDriveTitle] = useState('')
  const [showDriveTitleInput, setShowDriveTitleInput] = useState(false)

  const startEdit = () => {
    if (resume) {
      setEditContent(resume.resumeText ?? '')
      setEditing(true)
    }
  }

  const saveEdit = async () => {
    if (!resume) return
    setSaving(true)
    try {
      await onUpdate(resume.id, editContent)
      setEditing(false)
    } finally {
      setSaving(false)
    }
  }

  const handleCopy = async () => {
    if (!resume) return
    await navigator.clipboard.writeText(editing ? editContent : (resume.resumeText ?? ''))
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const openDriveSave = () => {
    if (!resume) return
    setDriveTitle(`${resume.role} - ${resume.company} Resume`)
    setShowDriveTitleInput(true)
  }

  const confirmDriveSave = () => {
    if (!resume || !driveTitle.trim()) return
    onSaveToDrive(resume.id, driveTitle.trim())
    setShowDriveTitleInput(false)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { setEditing(false); setShowDriveTitleInput(false) }; onOpenChange(o) }}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-[var(--lagoon)]" />
            {resume?.role} &mdash; {resume?.company}
          </DialogTitle>
          <DialogDescription>
            {resume && (
              <span className="flex items-center gap-3 text-xs">
                <span>{new Date(resume.createdAt).toLocaleString()}</span>
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        {/* Action bar */}
        <div className="flex items-center gap-2 border-b border-[var(--line)] pb-3">
          {!editing ? (
            <button
              onClick={startEdit}
              className="flex items-center gap-1 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs font-medium text-[var(--sea-ink-soft)] hover:bg-[var(--surface-strong)]"
            >
              <PencilSimple className="h-3.5 w-3.5" />
              Edit
            </button>
          ) : (
            <button
              onClick={saveEdit}
              disabled={saving}
              className="flex items-center gap-1 rounded-lg bg-[var(--lagoon)] px-2.5 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {saving ? <CircleNotch className="h-3.5 w-3.5 animate-spin" /> : <FloppyDisk className="h-3.5 w-3.5" />}
              {saving ? 'Saving...' : 'Save'}
            </button>
          )}
          {editing && (
            <button
              onClick={() => setEditing(false)}
              className="rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs font-medium text-[var(--sea-ink-soft)] hover:bg-[var(--surface-strong)]"
            >
              Cancel
            </button>
          )}
          <button
            onClick={handleCopy}
            className="flex items-center gap-1 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs font-medium text-[var(--sea-ink-soft)] hover:bg-[var(--surface-strong)]"
          >
            {copied ? <CheckCircle className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <div className="flex-1" />
          {resume && !resume.driveUrl && (
            showDriveTitleInput ? (
              <div className="flex items-center gap-1.5">
                <input
                  autoFocus
                  value={driveTitle}
                  onChange={(e) => setDriveTitle(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') confirmDriveSave(); if (e.key === 'Escape') setShowDriveTitleInput(false) }}
                  placeholder="Document title..."
                  className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs focus:border-[var(--lagoon)] focus:outline-none w-48"
                />
                <button
                  onClick={confirmDriveSave}
                  disabled={!driveTitle.trim() || savingToDrive === resume.id}
                  className="flex items-center gap-1 rounded-lg bg-[var(--lagoon)] px-2.5 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                >
                  {savingToDrive === resume.id ? <CircleNotch className="h-3.5 w-3.5 animate-spin" /> : <GoogleDriveLogo className="h-3.5 w-3.5" />}
                  Save
                </button>
                <button
                  onClick={() => setShowDriveTitleInput(false)}
                  className="rounded-lg border border-[var(--line)] px-2 py-1.5 text-xs text-[var(--sea-ink-soft)] hover:bg-[var(--surface-strong)]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                onClick={openDriveSave}
                disabled={savingToDrive === resume.id}
                className="flex items-center gap-1 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs font-medium text-[var(--sea-ink-soft)] hover:bg-[var(--surface-strong)] disabled:opacity-50"
              >
                <GoogleDriveLogo className="h-3.5 w-3.5" />
                Save to Drive
              </button>
            )
          )}
          {resume?.driveUrl && (
            <a
              href={resume.driveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 rounded-lg border border-green-200 bg-green-50 px-2.5 py-1.5 text-xs font-medium text-green-700 hover:bg-green-100"
            >
              <ArrowSquareOut className="h-3.5 w-3.5" />
              Open in Drive
            </a>
          )}
        </div>

        {/* Content area */}
        <div className="flex-1 min-h-0 overflow-auto">
          {editing ? (
            <textarea
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              className="h-full min-h-[50vh] w-full resize-none rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4 text-sm text-[var(--sea-ink)] leading-relaxed focus:border-[var(--lagoon)] focus:outline-none"
            />
          ) : (
            <div className="whitespace-pre-wrap rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4 text-sm text-[var(--sea-ink)] leading-relaxed">
              {resume?.resumeText}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

// --- Main Component ---

export function ResumeGenerator({
  initialHistory,
}: {
  initialHistory: GeneratedResume[]
}) {
  const [company, setCompany] = useState('')
  const [role, setRole] = useState('')
  const [jobDescription, setJobDescription] = useState('')

  const [generating, setGenerating] = useState(false)
  const [result, setResult] = useState<GeneratedResume | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [savingToDrive, setSavingToDrive] = useState<number | null>(null)

  const [editingResult, setEditingResult] = useState(false)
  const [editContent, setEditContent] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  const [expanded, setExpanded] = useState(false)

  const [showDriveTitleInput, setShowDriveTitleInput] = useState(false)
  const [driveTitle, setDriveTitle] = useState('')

  const [history, setHistory] = useState(initialHistory)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [viewingResume, setViewingResume] = useState<GeneratedResume | null>(null)

  const isBusy = generating

  const handleGenerate = useCallback(async () => {
    if (!company.trim() || !role.trim()) {
      setError('Please provide both company and role.')
      return
    }

    setError(null)
    setResult(null)
    setEditingResult(false)
    setExpanded(false)
    setShowDriveTitleInput(false)
    setGenerating(true)

    try {
      const resume = await generateAndSaveResume({
        data: { company: company.trim(), role: role.trim(), jobDescription: jobDescription.trim() || undefined },
      })
      setResult(resume)
      setHistory((prev) => [resume, ...prev])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Generation failed')
    } finally {
      setGenerating(false)
    }
  }, [company, role, jobDescription])

  const handleCopy = async (text: string) => {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleSaveToDrive = async (id: number, title: string) => {
    setSavingToDrive(id)
    try {
      const { docUrl } = await saveResumeToDrive({ data: { id, title } })
      setHistory((prev) => prev.map((h) => (h.id === id ? { ...h, driveUrl: docUrl } : h)))
      if (result?.id === id) setResult((prev) => prev ? { ...prev, driveUrl: docUrl } : prev)
      if (viewingResume?.id === id) setViewingResume((prev) => prev ? { ...prev, driveUrl: docUrl } : prev)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save to Drive')
    } finally {
      setSavingToDrive(null)
    }
  }

  const handleUpdateContent = async (id: number, resumeText: string) => {
    const updated = await updateGeneratedResume({ data: { id, resumeText } })
    setHistory((prev) => prev.map((h) => (h.id === id ? { ...h, resumeText } : h)))
    if (result?.id === id) setResult((prev) => prev ? { ...prev, resumeText } : prev)
    if (viewingResume?.id === id) setViewingResume((prev) => prev ? { ...prev, resumeText } : prev)
    return updated
  }

  const handleDelete = async (id: number) => {
    await deleteGeneratedResume({ data: { id } })
    setHistory((prev) => prev.filter((h) => h.id !== id))
    if (result?.id === id) setResult(null)
  }

  const handleReset = () => {
    setResult(null)
    setCompany('')
    setRole('')
    setJobDescription('')
    setError(null)
    setEditingResult(false)
    setExpanded(false)
    setShowDriveTitleInput(false)
  }

  const startResultEdit = () => {
    if (result) {
      setEditContent(result.resumeText ?? '')
      setEditingResult(true)
      setExpanded(true)
    }
  }

  const saveResultEdit = async () => {
    if (!result) return
    setSavingEdit(true)
    try {
      await handleUpdateContent(result.id, editContent)
      setEditingResult(false)
    } finally {
      setSavingEdit(false)
    }
  }

  const openDriveSaveForResult = () => {
    if (!result) return
    setDriveTitle(`${result.role} - ${result.company} Resume`)
    setShowDriveTitleInput(true)
  }

  const confirmDriveSaveForResult = async () => {
    if (!result || !driveTitle.trim()) return
    setShowDriveTitleInput(false)
    await handleSaveToDrive(result.id, driveTitle.trim())
  }

  return (
    <section className="island-shell mt-6 rounded-2xl p-6">
      <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold text-[var(--sea-ink)]">
        <FileText className="h-5 w-5 text-[var(--lagoon)]" />
        Resume Generator
      </h2>
      <p className="mb-4 text-sm text-[var(--sea-ink-soft)]">
        Paste a job description to tailor your primary resume — adjusting titles and bullet points to match the role.
      </p>

      {/* --- Input form --- */}
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <input
            type="text"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Company name"
            disabled={isBusy}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--sea-ink)] placeholder:text-[var(--sea-ink-soft)] focus:border-[var(--lagoon)] focus:outline-none disabled:opacity-50"
          />
          <input
            type="text"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="Role / Job title"
            disabled={isBusy}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--sea-ink)] placeholder:text-[var(--sea-ink-soft)] focus:border-[var(--lagoon)] focus:outline-none disabled:opacity-50"
          />
        </div>
        <textarea
          value={jobDescription}
          onChange={(e) => setJobDescription(e.target.value)}
          placeholder="Paste the job description here..."
          rows={8}
          disabled={isBusy}
          className="w-full resize-none rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--sea-ink)] placeholder:text-[var(--sea-ink-soft)] focus:border-[var(--lagoon)] focus:outline-none disabled:opacity-50"
        />

        <button
          onClick={handleGenerate}
          disabled={isBusy || !company.trim() || !role.trim()}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--lagoon)] px-4 py-3 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {generating ? (
            <><CircleNotch className="h-4 w-4 animate-spin" /> Generating tailored resume...</>
          ) : (
            <><FileText className="h-4 w-4" /> Generate Resume</>
          )}
        </button>
      </div>

      {/* --- Generating indicator --- */}
      {generating && (
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-[var(--lagoon)]/30 bg-[var(--lagoon)]/5 px-4 py-4">
          <CircleNotch className="h-5 w-5 animate-spin text-[var(--lagoon)]" />
          <div>
            <div className="text-sm font-medium text-[var(--sea-ink)]">Tailoring resume with AI...</div>
            <div className="mt-0.5 text-xs text-[var(--sea-ink-soft)]">
              Using your primary resume and experience profile. This may take up to a minute.
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-600">{error}</div>
      )}

      {/* --- Result --- */}
      {result && (
        <div className="mt-4 rounded-xl border border-[var(--lagoon)]/30 bg-[var(--lagoon)]/5 p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="text-xs font-medium uppercase tracking-wider text-[var(--lagoon)]">
              Generated Resume
            </div>
            <div className="flex-1" />
            {!editingResult ? (
              <button onClick={startResultEdit} className="flex items-center gap-1 rounded-full border border-[var(--line)] px-2.5 py-1 text-xs font-medium text-[var(--sea-ink)] hover:bg-[var(--surface-strong)]">
                <PencilSimple className="h-3 w-3" /> Edit
              </button>
            ) : (
              <>
                <button onClick={saveResultEdit} disabled={savingEdit} className="flex items-center gap-1 rounded-full bg-[var(--lagoon)] px-2.5 py-1 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50">
                  {savingEdit ? <CircleNotch className="h-3 w-3 animate-spin" /> : <FloppyDisk className="h-3 w-3" />}
                  {savingEdit ? 'Saving...' : 'Save'}
                </button>
                <button onClick={() => setEditingResult(false)} className="rounded-full border border-[var(--line)] px-2.5 py-1 text-xs font-medium text-[var(--sea-ink-soft)] hover:bg-[var(--surface-strong)]">
                  Cancel
                </button>
              </>
            )}
            <button onClick={() => handleCopy(editingResult ? editContent : (result.resumeText ?? ''))} className="flex items-center gap-1 rounded-full border border-[var(--line)] px-2.5 py-1 text-xs font-medium text-[var(--sea-ink)] hover:bg-[var(--surface-strong)]">
              {copied ? <CheckCircle className="h-3 w-3 text-green-600" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            {!result.driveUrl && (
              showDriveTitleInput ? (
                <>
                  <input
                    autoFocus
                    value={driveTitle}
                    onChange={(e) => setDriveTitle(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') confirmDriveSaveForResult(); if (e.key === 'Escape') setShowDriveTitleInput(false) }}
                    placeholder="Document title..."
                    className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs focus:border-[var(--lagoon)] focus:outline-none w-44"
                  />
                  <button
                    onClick={confirmDriveSaveForResult}
                    disabled={!driveTitle.trim() || savingToDrive === result.id}
                    className="flex items-center gap-1 rounded-full bg-[var(--lagoon)] px-2.5 py-1 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {savingToDrive === result.id ? <CircleNotch className="h-3 w-3 animate-spin" /> : <GoogleDriveLogo className="h-3 w-3" />}
                    Save
                  </button>
                  <button onClick={() => setShowDriveTitleInput(false)} className="rounded-full border border-[var(--line)] px-2 py-1 text-xs text-[var(--sea-ink-soft)] hover:bg-[var(--surface-strong)]">
                    ✕
                  </button>
                </>
              ) : (
                <button onClick={openDriveSaveForResult} disabled={savingToDrive === result.id} className="flex items-center gap-1 rounded-full border border-[var(--line)] px-2.5 py-1 text-xs font-medium text-[var(--sea-ink)] hover:bg-[var(--surface-strong)] disabled:opacity-50">
                  {savingToDrive === result.id ? <CircleNotch className="h-3 w-3 animate-spin" /> : <GoogleDriveLogo className="h-3 w-3" />}
                  Save to Drive
                </button>
              )
            )}
            {result.driveUrl && (
              <a href={result.driveUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700 hover:bg-green-100">
                <ArrowSquareOut className="h-3 w-3" /> Open in Drive
              </a>
            )}
            <button onClick={() => setExpanded(!expanded)} className="flex items-center gap-1 rounded-full border border-[var(--line)] px-2.5 py-1 text-xs font-medium text-[var(--sea-ink-soft)] hover:bg-[var(--surface-strong)]" title={expanded ? 'Collapse' : 'Expand'}>
              {expanded ? <ArrowsInSimple className="h-3 w-3" /> : <ArrowsOutSimple className="h-3 w-3" />}
            </button>
            <button onClick={handleReset} className="flex items-center gap-1 rounded-full border border-[var(--line)] px-2.5 py-1 text-xs font-medium text-[var(--sea-ink)] hover:bg-[var(--surface-strong)]">
              New
            </button>
          </div>

          {editingResult ? (
            <textarea
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              className={`w-full resize-none rounded-lg border border-[var(--line)] bg-white p-4 text-sm text-[var(--sea-ink)] leading-relaxed focus:border-[var(--lagoon)] focus:outline-none ${
                expanded ? 'min-h-[60vh]' : 'min-h-[16rem]'
              }`}
            />
          ) : (
            <div className={`whitespace-pre-wrap text-sm text-[var(--sea-ink)] leading-relaxed ${
              expanded ? '' : 'max-h-60 overflow-y-auto'
            }`}>
              {result.resumeText}
            </div>
          )}
        </div>
      )}

      {/* --- History --- */}
      {history.length > 0 && (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setHistoryOpen(!historyOpen)}
            className="flex w-full items-center justify-between rounded-xl border border-[var(--line)] px-4 py-3 text-left text-sm font-medium text-[var(--sea-ink)] hover:bg-[var(--surface)]"
          >
            <span>History ({history.length})</span>
            {historyOpen ? <CaretUp className="h-4 w-4 text-[var(--sea-ink-soft)]" /> : <CaretDown className="h-4 w-4 text-[var(--sea-ink-soft)]" />}
          </button>
          {historyOpen && (
            <div className="mt-2 space-y-2">
              {history.map((item) => (
                <div key={item.id} className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-[var(--sea-ink)]">
                        {item.role} &mdash; {item.company}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--sea-ink-soft)]">
                        <span>{new Date(item.createdAt).toLocaleDateString()}</span>
                        {item.driveUrl && (
                          <a href={item.driveUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-0.5 text-[var(--lagoon-deep)] hover:underline">
                            <GoogleDriveLogo className="h-3 w-3" /> Drive
                          </a>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button onClick={() => setViewingResume(item)} className="rounded-lg p-1.5 text-[var(--sea-ink-soft)] hover:bg-[var(--surface-strong)]" title="View & Edit">
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button onClick={() => handleCopy(item.resumeText ?? '')} className="rounded-lg p-1.5 text-[var(--sea-ink-soft)] hover:bg-[var(--surface-strong)]" title="Copy">
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      {!item.driveUrl && (
                        <button
                          onClick={() => {
                            setViewingResume(item)
                          }}
                          disabled={savingToDrive === item.id}
                          className="rounded-lg p-1.5 text-[var(--sea-ink-soft)] hover:bg-[var(--surface-strong)] disabled:opacity-50"
                          title="Save to Drive"
                        >
                          {savingToDrive === item.id ? <CircleNotch className="h-3.5 w-3.5 animate-spin" /> : <GoogleDriveLogo className="h-3.5 w-3.5" />}
                        </button>
                      )}
                      <button onClick={() => handleDelete(item.id)} className="rounded-lg p-1.5 text-red-400 hover:bg-red-50" title="Delete">
                        <Trash className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* --- History viewer modal --- */}
      <ResumeViewerModal
        resume={viewingResume}
        open={viewingResume !== null}
        onOpenChange={(open) => { if (!open) setViewingResume(null) }}
        onUpdate={async (id, resumeText) => { await handleUpdateContent(id, resumeText) }}
        onSaveToDrive={(id, title) => handleSaveToDrive(id, title)}
        savingToDrive={savingToDrive}
      />
    </section>
  )
}
