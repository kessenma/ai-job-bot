import { useCallback, useEffect, useState } from 'react'
import { Linking } from 'nitro-ui-core'
import { Text, View } from 'nitro-ui-renderer'
import { useNavigation, type StackNavigationProp } from 'nitro-ui-navigation'
import { dryRun } from '../api/apply'
import { addJobNote, getJobDetail, mergeJobs, revealClient, setJobStatus, type Interview, type JobDetail, type JobStatus, type TimelineEvent } from '../api/contacts'
import { getInterviewCalendar, setInterviewOutcome, stageLabel } from '../api/interviews'
import { dateTime, day } from '../lib/dates'
import { jobBadges } from '../lib/jobBadges'
import { loadPrefs } from '../lib/prefs'
import type { JobLead } from '../lib/shared'
import { Badge, Button, Card, Pressable, Screen, alert, confirm, errorMessage, prompt, useTheme } from '../ui'

type Nav = StackNavigationProp<{ Company: { id: number }; Contact: { id: number }; JobDetail: { id: number }; InterviewForm: { jobId: number; interview?: Interview } }>

const EVENT_LABELS: Record<string, string> = {
  saved: 'Saved',
  outreach: 'Recruiter reached out',
  applied: 'Applied',
  interview: 'Interview',
  offer: 'Offer',
  rejection: 'Rejected',
  note: 'Note',
  email: 'Email',
  client_revealed: 'Client named',
  merged: 'Merged',
  status: 'Status',
}

const STATUSES: { id: JobStatus; label: string }[] = [
  { id: 'applied', label: 'Applied' },
  { id: 'interviewing', label: 'Interviewing' },
  { id: 'offer', label: 'Offer' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'withdrawn', label: 'Withdrew' },
]

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  const theme = useTheme()
  if (!value) return null
  return (
    <View layout={{ gap: 2 }}>
      <Text color={theme.textMuted} fontSize={12}>
        {label}
      </Text>
      <Text color={theme.text} fontSize={15}>
        {value}
      </Text>
    </View>
  )
}

function LinkRow({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  const theme = useTheme()
  return (
    <Pressable onPress={onPress} layout={{ gap: 2, paddingVertical: 2 }}>
      <Text color={theme.textMuted} fontSize={12}>
        {label}
      </Text>
      <Text color={theme.primaryLight} fontSize={15}>
        {`${value} ›`}
      </Text>
    </Pressable>
  )
}

function EventRow({ event }: { event: TimelineEvent }) {
  const theme = useTheme()
  return (
    <View layout={{ gap: 2, paddingVertical: 6 }}>
      <Text color={theme.textMuted} fontSize={12}>
        {[day(event.at), EVENT_LABELS[event.type] ?? event.type, event.contactName].filter(Boolean).join(' · ')}
      </Text>
      {event.notes ? (
        <Text color={theme.text} fontSize={14}>
          {event.notes}
        </Text>
      ) : null}
    </View>
  )
}

const OUTCOME_LABELS: Record<string, string> = { passed: 'Passed', rejected: 'Rejected', withdrew: 'Withdrew', cancelled: 'Cancelled' }

/** Asks how an interview went and saves the answer. Returns true when something was saved. */
export async function askOutcome(interview: { id: number; stage: string }): Promise<boolean> {
  const choice = await alert(`How did the ${stageLabel(interview.stage).toLowerCase()} go?`, '', [
    { text: 'Still waiting', style: 'cancel' },
    { text: 'Passed', style: 'default' },
    { text: 'Rejected', style: 'destructive' },
    { text: 'I withdrew', style: 'default' },
  ])
  const outcome = (['', 'passed', 'rejected', 'withdrew'] as const)[choice]
  if (!outcome) return false
  const notes = await prompt('Anything to remember?', { message: 'Optional: feedback, next steps.', confirmText: 'Save' })
  await setInterviewOutcome(interview.id, outcome, notes ?? undefined)
  return true
}

function InterviewRow({ interview, onEdit, onChanged }: { interview: Interview; onEdit: () => void; onChanged: () => void }) {
  const theme = useTheme()
  const past = interview.startsAt ? Date.parse(interview.startsAt) + (interview.durationMin ?? 60) * 60_000 < Date.now() : false
  const pending = interview.outcome === 'pending'
  async function calendar() {
    try {
      const { googleCalendarUrl } = await getInterviewCalendar(interview.id)
      if (googleCalendarUrl) await Linking.openURL(googleCalendarUrl)
    } catch (error) {
      await alert('Could not open the calendar', errorMessage(error))
    }
  }
  async function outcome() {
    try {
      if (await askOutcome(interview)) onChanged()
    } catch (error) {
      await alert('Could not save', errorMessage(error))
    }
  }
  return (
    <View layout={{ gap: 4, paddingVertical: 6 }}>
      <Text color={pending ? theme.text : theme.textSecondary} fontSize={15} fontWeight="semibold">
        {[stageLabel(interview.stage), pending ? null : OUTCOME_LABELS[interview.outcome]].filter(Boolean).join(' · ')}
      </Text>
      <Text color={theme.textMuted} fontSize={13}>
        {[dateTime(interview.startsAt), interview.format, interview.durationMin ? `${interview.durationMin} min` : null].filter(Boolean).join(' · ')}
      </Text>
      {interview.locationOrLink ? (
        <Text color={theme.textMuted} fontSize={13}>
          {interview.locationOrLink}
        </Text>
      ) : null}
      {interview.prepNotes ? (
        <Text color={theme.textSecondary} fontSize={13}>
          {interview.prepNotes}
        </Text>
      ) : null}
      {pending ? (
        <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {past ? <Button small title="How did it go?" onPress={outcome} /> : <Button small variant="secondary" title="Add to calendar" onPress={calendar} />}
          {interview.locationOrLink && /^https?:/.test(interview.locationOrLink) ? (
            <Button small variant="secondary" title="Join" onPress={() => Linking.openURL(interview.locationOrLink!).catch(() => undefined)} />
          ) : null}
          <Button small variant="ghost" title="Edit" onPress={onEdit} />
        </View>
      ) : null}
    </View>
  )
}

export function JobDetailScreen({ route }: { route: { params: { id?: number; job?: JobLead } } }) {
  const theme = useTheme()
  const navigation = useNavigation<Nav>()
  const id = route.params.id ?? route.params.job?.id
  const [data, setData] = useState<JobDetail | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (id == null) return
    try {
      setData(await getJobDetail(id))
    } catch (error) {
      await alert('Could not load job', errorMessage(error))
    }
  }, [id])

  useEffect(() => {
    load()
  }, [load])
  useEffect(() => navigation.addListener('focus', () => load()), [navigation, load])

  async function run(label: string, work: () => Promise<unknown>) {
    setBusy(label)
    try {
      await work()
      await load()
    } catch (error) {
      await alert('Something went wrong', errorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  async function reveal() {
    if (id == null) return
    const name = await prompt('Who is the client?', { message: 'The company the recruiter is hiring for.', placeholder: 'Payfin GmbH', confirmText: 'Save' })
    if (!name?.trim()) return
    await run('reveal', async () => {
      const result = await revealClient(id, name)
      for (const dup of result.possibleDuplicates) {
        const same = await confirm(
          'Same role?',
          `"${dup.role ?? 'Untitled'}" at ${dup.company} is already tracked${dup.applicationStatus ? ` (${dup.applicationStatus})` : ''}. Merge the two into this one?`,
          'Merge',
        )
        if (same) await mergeJobs(id, dup.id)
      }
    })
  }

  async function note() {
    if (id == null) return
    const text = await prompt('Add note', { confirmText: 'Add' })
    if (!text?.trim()) return
    await run('note', () => addJobNote(id, text))
  }

  async function startDryRun(job: JobLead, url: string) {
    await run('dry', async () => {
      await dryRun({ jobUrl: url, company: job.company, role: job.role, jobId: job.id })
      await alert('Ready to review', 'The form was filled but not sent. Review it in the Apply tab.')
    })
  }

  const job = data?.job ?? route.params.job
  if (!job) return <Screen loading />
  const url = job.jobUrl || job.sourceUrl || ''
  const unnamed = data ? data.company == null && data.via != null : false
  const badges = jobBadges({ ...job, agency: unnamed }, loadPrefs())

  return (
    <Screen loading={!data}>
      <View layout={{ gap: 4 }}>
        <Text color={theme.text} fontSize={22} fontWeight="bold">
          {job.role || 'Untitled role'}
        </Text>
        <Text color={theme.textSecondary} fontSize={17}>
          {unnamed ? `Client not named yet${job.clientHint ? ` · ${job.clientHint}` : ''}` : job.company}
        </Text>
      </View>
      {badges.length ? (
        <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {badges.map(badge => (
            <Badge key={badge.label} label={badge.label} tone={badge.tone} />
          ))}
        </View>
      ) : null}

      {data && (data.via || data.contact || data.company) ? (
        <Card>
          {data.company ? <LinkRow label="Company" value={data.company.name} onPress={() => navigation.push('Company', { id: data.company!.id })} /> : null}
          {data.via ? <LinkRow label="Through" value={data.via.name} onPress={() => navigation.push('Company', { id: data.via!.id })} /> : null}
          {data.contact ? <LinkRow label="Contact" value={data.contact.name} onPress={() => navigation.push('Contact', { id: data.contact!.id })} /> : null}
          {unnamed ? <Button small title="Client named? Add it" loading={busy === 'reveal'} onPress={reveal} /> : null}
        </Card>
      ) : null}

      <Card title="Status">
        <Text color={theme.textSecondary} fontSize={15}>
          {job.applicationStatus || 'Not applied'}
        </Text>
        <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {STATUSES.map(s => (
            <Button key={s.id} small variant="secondary" title={s.label} loading={busy === s.id} onPress={() => id != null && run(s.id, () => setJobStatus(id, s.id))} />
          ))}
        </View>
      </Card>

      <Card title="Interviews">
        {data?.interviews.length ? (
          data.interviews.map(i => (
            <InterviewRow key={i.id} interview={i} onChanged={load} onEdit={() => id != null && navigation.push('InterviewForm', { jobId: id, interview: i })} />
          ))
        ) : (
          <Text color={theme.textMuted} fontSize={14}>
            None yet.
          </Text>
        )}
        <Button small variant="secondary" title="Add interview" onPress={() => id != null && navigation.push('InterviewForm', { jobId: id })} />
      </Card>

      <Card title="Timeline">
        {data?.timeline.length ? data.timeline.map(e => <EventRow key={e.id} event={e} />) : (
          <Text color={theme.textMuted} fontSize={14}>
            Nothing yet.
          </Text>
        )}
        <Button small variant="secondary" title="Add note" loading={busy === 'note'} onPress={note} />
      </Card>

      <Card title="Details">
        <Row label="Location" value={job.location} />
        <Row label="Platform" value={job.atsPlatform !== 'unknown' ? job.atsPlatform : null} />
        <Row label="Fit score" value={job.suitabilityScore != null ? `${job.suitabilityScore}/10` : null} />
        <Row label="Why" value={job.suitabilityReason} />
        <Row label="Found on" value={job.source} />
        <Row label="Added" value={job.date} />
      </Card>
      {url ? (
        <View layout={{ gap: 10 }}>
          <Button title="Open posting" variant="secondary" onPress={() => Linking.openURL(url).catch(() => undefined)} />
          <Button title="Dry run application" onPress={() => startDryRun(job, url)} loading={busy === 'dry'} />
          <Text color={theme.textDim} fontSize={12}>
            A dry run fills the form on the server without sending it. It can take a minute or two.
          </Text>
        </View>
      ) : null}
    </Screen>
  )
}
