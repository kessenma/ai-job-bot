import { useEffect, useState } from 'react'
import { Text, View } from 'nitro-ui-renderer'
import { useNavigation, type StackNavigationProp } from 'nitro-ui-navigation'
import { listContacts, logOutreach, type ContactWithCompany } from '../api/contacts'
import type { JobsStack } from '../App'
import { Button, Card, Chip, Field, Screen, alert, errorMessage, useTheme } from '../ui'

const FOLLOW_UPS = [
  { days: 0, label: 'No reminder' },
  { days: 3, label: 'In 3 days' },
  { days: 7, label: 'In a week' },
  { days: 14, label: 'In 2 weeks' },
]

function number(text: string): number | null {
  const n = Number(text.replace(/[^0-9]/g, ''))
  if (!n) return null
  return n < 1000 ? n * 1000 : n // "70" means 70k
}

/** A recruiter or hiring manager reached out about a role. */
export function LogOutreachScreen({ route }: { route: { params?: { contactId?: number } } }) {
  const theme = useTheme()
  const navigation = useNavigation<StackNavigationProp<JobsStack>>()
  const [contacts, setContacts] = useState<ContactWithCompany[] | null>(null)
  const [contactId, setContactId] = useState<number | null>(route.params?.contactId ?? null)
  const [name, setName] = useState('')
  const [agency, setAgency] = useState('')
  const [inHouse, setInHouse] = useState(false)
  const [profile, setProfile] = useState('')
  const [email, setEmail] = useState('')
  const [title, setTitle] = useState('')
  const [location, setLocation] = useState('')
  const [remote, setRemote] = useState(false)
  const [salaryMin, setSalaryMin] = useState('')
  const [salaryMax, setSalaryMax] = useState('')
  const [clientKnown, setClientKnown] = useState(false)
  const [client, setClient] = useState('')
  const [hint, setHint] = useState('')
  const [notes, setNotes] = useState('')
  const [followUp, setFollowUp] = useState(7)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    listContacts()
      .then(list => setContacts(list.slice(0, 8)))
      .catch(() => setContacts([]))
  }, [])

  const picked = contacts?.find(c => c.id === contactId) ?? null
  const pickedIsAgency = picked ? picked.companyKind === 'agency' : !inHouse

  async function save() {
    if (!contactId && !name.trim()) return alert('Who reached out?', 'Enter their name or pick someone you logged before.')
    if (!title.trim()) return alert('What role?', 'Enter the job title they pitched.')
    setSaving(true)
    try {
      const link = profile.trim()
      const result = await logOutreach({
        contactId,
        contact: contactId
          ? null
          : {
              name: name.trim(),
              companyName: agency.trim() || null,
              role: inHouse ? 'inhouse_recruiter' : 'agency_recruiter',
              email: email.trim() || null,
              linkedinUrl: /linkedin\./i.test(link) ? link : null,
              xingUrl: /xing\./i.test(link) ? link : null,
            },
        title: title.trim(),
        location: location.trim() || null,
        remote,
        salaryMin: number(salaryMin),
        salaryMax: number(salaryMax),
        clientName: clientKnown || !pickedIsAgency ? client.trim() || null : null,
        clientHint: clientKnown ? null : hint.trim() || null,
        notes: notes.trim() || null,
        followUpDays: followUp || null,
      })
      navigation.replace('JobDetail', { id: result.jobId })
    } catch (error) {
      await alert('Could not save', errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Screen loading={contacts === null}>
      <Card title="Who reached out">
        {contacts && contacts.length ? (
          <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="Someone new" active={contactId === null} onPress={() => setContactId(null)} />
            {contacts.map(c => (
              <Chip key={c.id} label={c.companyName ? `${c.name} (${c.companyName})` : c.name} active={contactId === c.id} onPress={() => setContactId(c.id)} />
            ))}
          </View>
        ) : null}
        {contactId === null ? (
          <>
            <Field label="Name" placeholder="Anna Becker" onChange={setName} />
            <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip label="Agency recruiter" active={!inHouse} onPress={() => setInHouse(false)} />
              <Chip label="Works at the company" active={inHouse} onPress={() => setInHouse(true)} />
            </View>
            <Field label={inHouse ? 'Company' : 'Agency'} placeholder={inHouse ? 'Northwind GmbH' : 'Hays'} onChange={setAgency} />
            <Field label="LinkedIn or Xing link (optional)" placeholder="linkedin.com/in/…" onChange={setProfile} />
            <Field label="Email (optional)" onChange={setEmail} />
          </>
        ) : null}
      </Card>

      <Card title="The role">
        <Field label="Job title" placeholder="Senior React Native Developer" onChange={setTitle} />
        <Field label="City (optional)" placeholder="München" onChange={setLocation} />
        <View layout={{ flexDirection: 'row' }}>
          <Chip label="Remote" active={remote} onPress={() => setRemote(v => !v)} />
        </View>
        <Field label="Salary from (optional, € a year)" placeholder="70000" onChange={setSalaryMin} />
        <Field label="Salary to (optional)" placeholder="85000" onChange={setSalaryMax} />
      </Card>

      {pickedIsAgency && !(contactId === null && inHouse) ? (
        <Card title="Client">
          <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="Not told yet" active={!clientKnown} onPress={() => setClientKnown(false)} />
            <Chip label="Named" active={clientKnown} onPress={() => setClientKnown(true)} />
          </View>
          {clientKnown ? (
            <Field label="Company" placeholder="Payfin GmbH" onChange={setClient} />
          ) : (
            <Field label="What they said about it (optional)" placeholder="Fintech, ~200 people, Munich" onChange={setHint} />
          )}
        </Card>
      ) : null}

      <Card title="Notes and reminder">
        <Field label="Notes (optional)" placeholder="Called on Tuesday, interview process in 3 steps" onChange={setNotes} />
        <Text color={theme.textMuted} fontSize={13}>
          Remind me to follow up
        </Text>
        <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {FOLLOW_UPS.map(f => (
            <Chip key={f.days} label={f.label} active={followUp === f.days} onPress={() => setFollowUp(f.days)} />
          ))}
        </View>
      </Card>
      <Button title="Save" onPress={save} loading={saving} />
    </Screen>
  )
}
