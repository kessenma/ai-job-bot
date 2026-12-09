import { useCallback, useEffect, useState } from 'react'
import { Linking } from 'nitro-ui-core'
import { Text, View } from 'nitro-ui-renderer'
import {
  dismissError,
  getApplyErrors,
  getQueue,
  parseList,
  review,
  submitApproved,
  type ApplyError,
  type QueueItem,
  type QueueStatus,
} from '../api/apply'
import { Button, Card, CenteredSpinner, Pressable, Screen, alert, confirm, errorMessage, useTheme, type Theme } from '../ui'

const ORDER: QueueStatus[] = ['pending', 'approved', 'failed', 'submitted', 'expired', 'rejected']
const LABELS: Record<QueueStatus, string> = {
  pending: 'To review',
  approved: 'Approved, not sent yet',
  failed: 'Failed',
  submitted: 'Sent',
  expired: 'Posting gone',
  rejected: 'Skipped',
}

function statusColor(theme: Theme, status: QueueStatus): string {
  if (status === 'submitted') return theme.success
  if (status === 'failed' || status === 'expired') return theme.error
  if (status === 'approved') return theme.primary
  return theme.textMuted
}

function QueueCard({ item, onChanged }: { item: QueueItem; onChanged: () => void }) {
  const theme = useTheme()
  const [busy, setBusy] = useState<'approved' | 'rejected' | null>(null)
  const filled = parseList<{ label: string; value: string }>(item.filledFields)
  const unanswered = parseList<{ label: string; required?: boolean }>(item.unansweredQuestions)
  const skipped = parseList<{ label: string; required?: boolean }>(item.skippedFields)
  const missing = [...unanswered, ...skipped]

  async function mark(action: 'approved' | 'rejected') {
    setBusy(action)
    try {
      await review(item.id, action)
      onChanged()
    } catch (error) {
      await alert('Could not update', errorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  return (
    <View layout={{ padding: 14, gap: 6 }} style={{ background: theme.card, cornerRadius: 8 }}>
      <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View layout={{ flex: 1 }}>
          <Text color={theme.text} fontSize={16} fontWeight="semibold" numberOfLines={1} iosRenderer="core-text">
            {item.company}
          </Text>
        </View>
        {item.suitabilityScore != null ? (
          <Text color={theme.textMuted} fontSize={12} numberOfLines={1} iosRenderer="core-text">
            {`fit ${item.suitabilityScore}/10`}
          </Text>
        ) : null}
      </View>
      {item.role ? (
        <Text color={theme.textSecondary} fontSize={14}>
          {item.role}
        </Text>
      ) : null}
      <Text color={statusColor(theme, item.status)} fontSize={12}>
        {[LABELS[item.status], item.atsPlatform, `${filled.length} fields filled`, missing.length ? `${missing.length} unanswered` : null]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {missing.length > 0 && item.status === 'pending' ? (
        <Text color={theme.warning} fontSize={12}>
          {`Not filled: ${missing.slice(0, 4).map(field => field.label).join(', ')}${missing.length > 4 ? '…' : ''}`}
        </Text>
      ) : null}
      {item.failureReason ? (
        <Text color={theme.error} fontSize={12}>
          {item.failureReason}
        </Text>
      ) : null}
      <View layout={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
        {item.status === 'pending' ? (
          <>
            <Button small title="Approve" loading={busy === 'approved'} disabled={busy !== null} onPress={() => mark('approved')} />
            <Button small variant="secondary" title="Skip" loading={busy === 'rejected'} disabled={busy !== null} onPress={() => mark('rejected')} />
          </>
        ) : null}
        <Button small variant="ghost" title="Open" onPress={() => Linking.openURL(item.jobUrl).catch(() => undefined)} />
      </View>
    </View>
  )
}

function ErrorRow({ error, onDismissed }: { error: ApplyError; onDismissed: () => void }) {
  const theme = useTheme()
  return (
    <View layout={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
      <View layout={{ flex: 1, gap: 2 }}>
        <Text color={theme.text} fontSize={14}>
          {error.errorType.replace(/_/g, ' ')}
        </Text>
        <Text color={theme.textMuted} fontSize={12} numberOfLines={2}>
          {[error.errorMessage, error.jobUrl].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <Pressable
        onPress={async () => {
          try {
            await dismissError(error.id)
            onDismissed()
          } catch (err) {
            await alert('Could not dismiss', errorMessage(err))
          }
        }}
        layout={{ paddingHorizontal: 10, paddingVertical: 6 }}
      >
        <Text color={theme.primary} fontSize={13} numberOfLines={1} iosRenderer="core-text">
          Dismiss
        </Text>
      </Pressable>
    </View>
  )
}

/** The application queue: review dry runs, approve them, and send the approved ones. */
export function ApplyScreen() {
  const theme = useTheme()
  const [items, setItems] = useState<QueueItem[] | null>(null)
  const [errors, setErrors] = useState<ApplyError[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  const load = useCallback(async () => {
    try {
      const [queue, applyErrors] = await Promise.all([getQueue(), getApplyErrors()])
      setItems(queue)
      setErrors(applyErrors)
      setLoadError(null)
    } catch (error) {
      setLoadError(errorMessage(error))
      setItems(current => current ?? [])
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (items === null) return <CenteredSpinner />

  const approved = items.filter(item => item.status === 'approved')
  const sorted = [...items].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status))

  async function send() {
    const ok = await confirm(
      'Send applications?',
      `This submits ${approved.length} approved application${approved.length === 1 ? '' : 's'} for real.`,
      'Send',
    )
    if (!ok) return
    setSending(true)
    try {
      const result = await submitApproved(approved.map(item => item.id))
      const parts = [`${result.submitted} sent`]
      if (result.failed) parts.push(`${result.failed} failed`)
      if (result.expired) parts.push(`${result.expired} postings gone`)
      await alert('Done', parts.join(', ') + (result.errors.length ? `\n\n${result.errors.join('\n')}` : ''))
    } catch (error) {
      await alert('Sending failed', errorMessage(error))
    } finally {
      setSending(false)
      load()
    }
  }

  return (
    <Screen>
      <View layout={{ flexDirection: 'row', gap: 8 }}>
        <View layout={{ flex: 1 }}>
          <Button
            title={approved.length ? `Send ${approved.length} approved` : 'Nothing approved yet'}
            onPress={send}
            loading={sending}
            disabled={approved.length === 0}
          />
        </View>
        <Button title="Refresh" variant="secondary" onPress={load} />
      </View>
      {loadError ? (
        <Text color={theme.error} fontSize={13}>
          {`Could not load the queue: ${loadError}`}
        </Text>
      ) : null}
      {sorted.length === 0 ? (
        <Card>
          <Text color={theme.textMuted}>
            Nothing in the queue. Start a dry run from a job or a search result.
          </Text>
        </Card>
      ) : (
        <View layout={{ gap: 8 }}>
          {sorted.map(item => (
            <QueueCard key={item.id} item={item} onChanged={load} />
          ))}
        </View>
      )}
      {errors.length > 0 ? (
        <Card title={`Problems (${errors.length})`}>
          {errors.map(error => (
            <ErrorRow key={error.id} error={error} onDismissed={load} />
          ))}
        </Card>
      ) : null}
    </Screen>
  )
}
