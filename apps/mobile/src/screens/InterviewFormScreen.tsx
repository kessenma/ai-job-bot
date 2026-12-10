import { useState } from 'react'
import { Text, View } from 'nitro-ui-renderer'
import { useNavigation } from 'nitro-ui-navigation'
import type { Interview } from '../api/contacts'
import { STAGES, addInterview, updateInterview, type InterviewFormat, type InterviewStage } from '../api/interviews'
import { Button, Card, Chip, Field, Screen, alert, confirm, errorMessage, useTheme } from '../ui'

const DURATIONS = [30, 45, 60, 90]
const FORMATS: { id: InterviewFormat; label: string }[] = [
  { id: 'video', label: 'Video' },
  { id: 'phone', label: 'Phone' },
  { id: 'onsite', label: 'On site' },
]

function startOfDay(offset: number): Date {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + offset)
  return d
}

function dayLabel(d: Date, offset: number): string {
  if (offset === 0) return 'Today'
  if (offset === 1) return 'Tomorrow'
  return d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
}

/** Parses "10:00", "1000", "9.30", "14" into hours and minutes. */
function parseTime(text: string): [number, number] | null {
  const m = text.trim().match(/^(\d{1,2})(?:[:.h]?(\d{2}))?$/)
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2] ?? 0)
  return h < 24 && min < 60 ? [h, min] : null
}

/** Add or edit an interview. Times are entered in the phone's time zone. */
export function InterviewFormScreen({ route }: { route: { params: { jobId: number; interview?: Interview } } }) {
  const theme = useTheme()
  const navigation = useNavigation()
  const { jobId, interview } = route.params
  const existing = interview?.startsAt ? new Date(interview.startsAt) : null
  const days = Array.from({ length: 14 }, (_, i) => ({ offset: i, date: startOfDay(i) }))
  const initialDay = existing ? Math.max(0, Math.round((new Date(existing).setHours(0, 0, 0, 0) - startOfDay(0).getTime()) / 86_400_000)) : 1
  const [stage, setStage] = useState<InterviewStage>((interview?.stage as InterviewStage) ?? 'screen')
  const [dayOffset, setDayOffset] = useState(Math.min(initialDay, 13))
  const [showAllDays, setShowAllDays] = useState(initialDay > 6)
  const [time, setTime] = useState(existing ? `${existing.getHours()}:${String(existing.getMinutes()).padStart(2, '0')}` : '10:00')
  const [duration, setDuration] = useState(interview?.durationMin ?? 60)
  const [format, setFormat] = useState<InterviewFormat>((interview?.format as InterviewFormat) ?? 'video')
  const [where, setWhere] = useState(interview?.locationOrLink ?? '')
  const [notes, setNotes] = useState(interview?.prepNotes ?? '')
  const [saving, setSaving] = useState(false)

  async function save() {
    const hm = parseTime(time)
    if (!hm) return alert('What time?', 'Enter a time like 10:00 or 14:30.')
    const start = startOfDay(dayOffset)
    start.setHours(hm[0], hm[1])
    setSaving(true)
    try {
      const fields = { stage, startsAt: start.toISOString(), durationMin: duration, format, locationOrLink: where.trim() || null, prepNotes: notes.trim() || null }
      if (interview) await updateInterview(interview.id, fields)
      else await addInterview({ jobId, ...fields })
      navigation.goBack()
    } catch (error) {
      await alert('Could not save', errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  async function cancelInterview() {
    if (!interview || !(await confirm('Cancel this interview?', 'It stays in the timeline as cancelled.', 'Cancel interview', true))) return
    try {
      await updateInterview(interview.id, { cancelled: true })
      navigation.goBack()
    } catch (error) {
      await alert('Could not cancel', errorMessage(error))
    }
  }

  return (
    <Screen>
      <Card title="Stage">
        <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {STAGES.map(s => (
            <Chip key={s.id} label={s.label} active={stage === s.id} onPress={() => setStage(s.id)} />
          ))}
        </View>
      </Card>
      <Card title="When">
        <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(showAllDays ? days : days.slice(0, 7)).map(d => (
            <Chip key={d.offset} label={dayLabel(d.date, d.offset)} active={dayOffset === d.offset} onPress={() => setDayOffset(d.offset)} />
          ))}
          {showAllDays ? null : <Chip label="Later…" active={false} onPress={() => setShowAllDays(true)} />}
        </View>
        <Field label="Time" defaultValue={time} placeholder="10:00" onChange={setTime} />
        <Text color={theme.textMuted} fontSize={13}>
          Length
        </Text>
        <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {DURATIONS.map(m => (
            <Chip key={m} label={`${m} min`} active={duration === m} onPress={() => setDuration(m)} />
          ))}
        </View>
      </Card>
      <Card title="Where">
        <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {FORMATS.map(f => (
            <Chip key={f.id} label={f.label} active={format === f.id} onPress={() => setFormat(f.id)} />
          ))}
        </View>
        <Field label={format === 'onsite' ? 'Address' : format === 'phone' ? 'Phone number (optional)' : 'Meeting link (optional)'} defaultValue={where} onChange={setWhere} />
      </Card>
      <Card title="Preparation">
        <Field label="Notes (optional)" defaultValue={notes} placeholder="Who you'll meet, what to prepare" onChange={setNotes} />
      </Card>
      <Button title={interview ? 'Save changes' : 'Add interview'} onPress={save} loading={saving} />
      {interview ? <Button title="Cancel interview" variant="danger" onPress={cancelInterview} /> : null}
    </Screen>
  )
}
