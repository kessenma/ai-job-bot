import { useCallback, useEffect, useState } from 'react'
import { Linking } from 'nitro-ui-core'
import { Text, View } from 'nitro-ui-renderer'
import { useNavigation, type StackNavigationProp } from 'nitro-ui-navigation'
import { getContact, saveContact, setFollowUp, type ContactWithCompany } from '../api/contacts'
import { day, relativeDay } from '../lib/dates'
import { Button, Card, Chip, Pressable, Screen, alert, errorMessage, prompt, useTheme } from '../ui'

type Nav = StackNavigationProp<{ JobDetail: { id: number }; LogOutreach: { contactId?: number } }>

const ROLE_LABELS: Record<string, string> = {
  agency_recruiter: 'Agency recruiter',
  inhouse_recruiter: 'Recruiter at the company',
  hiring_manager: 'Hiring manager',
  other: 'Contact',
}

function open(url: string) {
  Linking.openURL(url).catch(() => undefined)
}

export function ContactScreen({ route }: { route: { params: { id: number } } }) {
  const theme = useTheme()
  const navigation = useNavigation<Nav>()
  const { id } = route.params
  const [data, setData] = useState<{ contact: ContactWithCompany; jobs: { id: number; role: string | null; company: string; companyId: number | null; clientHint: string | null; applicationStatus: string | null }[] } | null>(null)

  const load = useCallback(async () => {
    try {
      const d = await getContact(id)
      setData(d)
    } catch (error) {
      await alert('Could not load contact', errorMessage(error))
    }
  }, [id, navigation])

  useEffect(() => {
    load()
  }, [load])
  useEffect(() => navigation.addListener('focus', () => load()), [navigation, load])

  async function remind(days: number | null) {
    try {
      await setFollowUp(id, days == null ? null : new Date(Date.now() + days * 86_400_000).toISOString())
      await load()
    } catch (error) {
      await alert('Could not save', errorMessage(error))
    }
  }

  async function edit(field: 'email' | 'phone' | 'linkedinUrl' | 'xingUrl' | 'notes' | 'companyName', title: string) {
    if (!data) return
    const value = await prompt(title, { defaultValue: data.contact[field] ?? '', keyboard: field === 'email' ? 'email' : field.endsWith('Url') ? 'url' : 'text', confirmText: 'Save' })
    if (value === undefined) return
    try {
      const c = data.contact
      const moved = field === 'companyName'
      await saveContact({
        id,
        name: c.name,
        companyId: moved ? null : c.companyId,
        companyName: moved ? value : null,
        role: c.role as never,
        email: c.email,
        phone: c.phone,
        linkedinUrl: c.linkedinUrl,
        xingUrl: c.xingUrl,
        notes: c.notes,
        ...(moved ? {} : { [field]: value }),
      })
      await load()
    } catch (error) {
      await alert('Could not save', errorMessage(error))
    }
  }

  const c = data?.contact
  return (
    <Screen loading={!data}>
      {c ? (
        <>
          <View layout={{ gap: 4 }}>
            <Text color={theme.text} fontSize={22} fontWeight="bold">
              {c.name}
            </Text>
            <Text color={theme.textMuted} fontSize={14}>
              {[ROLE_LABELS[c.role ?? 'other'], c.companyName].filter(Boolean).join(' · ')}
            </Text>
            {c.lastContactAt ? (
              <Text color={theme.textMuted} fontSize={13}>
                {`Last contact ${day(c.lastContactAt)}`}
              </Text>
            ) : null}
          </View>

          <Card title="Follow up">
            <Text color={c.followUpAt && new Date(c.followUpAt) < new Date() ? theme.warning : theme.textMuted} fontSize={14}>
              {c.followUpAt ? `Reminder ${relativeDay(c.followUpAt)} (${day(c.followUpAt)})` : 'No reminder set.'}
            </Text>
            <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip label="In 3 days" active={false} onPress={() => remind(3)} />
              <Chip label="In a week" active={false} onPress={() => remind(7)} />
              <Chip label="In 2 weeks" active={false} onPress={() => remind(14)} />
              {c.followUpAt ? <Chip label="Done" active={false} onPress={() => remind(null)} /> : null}
            </View>
          </Card>

          <Card title="Reach them">
            {c.linkedinUrl || c.xingUrl || c.email || c.phone ? (
            <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {c.linkedinUrl ? <Button small variant="secondary" title="LinkedIn" onPress={() => open(c.linkedinUrl!)} /> : null}
              {c.xingUrl ? <Button small variant="secondary" title="Xing" onPress={() => open(c.xingUrl!)} /> : null}
              {c.email ? <Button small variant="secondary" title="Email" onPress={() => open(`mailto:${c.email}`)} /> : null}
              {c.phone ? <Button small variant="secondary" title="Call" onPress={() => open(`tel:${c.phone}`)} /> : null}
            </View>
            ) : null}
            <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Button small variant="ghost" title={c.email ? 'Change email' : 'Add email'} onPress={() => edit('email', 'Email')} />
              <Button small variant="ghost" title={c.phone ? 'Change phone' : 'Add phone'} onPress={() => edit('phone', 'Phone')} />
              <Button small variant="ghost" title={c.linkedinUrl ? 'Change LinkedIn' : 'Add LinkedIn'} onPress={() => edit('linkedinUrl', 'LinkedIn profile')} />
              <Button small variant="ghost" title={c.xingUrl ? 'Change Xing' : 'Add Xing'} onPress={() => edit('xingUrl', 'Xing profile')} />
            </View>
          </Card>

          <Card title="Roles they pitched">
            {data!.jobs.length ? (
              data!.jobs.map(job => (
                <Pressable key={job.id} onPress={() => navigation.push('JobDetail', { id: job.id })} layout={{ paddingVertical: 6, gap: 2 }}>
                  <Text color={theme.text} fontSize={15}>
                    {job.role || 'Untitled role'}
                  </Text>
                  <Text color={theme.textMuted} fontSize={12}>
                    {[job.companyId ? job.company : `client not named${job.clientHint ? `: ${job.clientHint}` : ''}`, job.applicationStatus].filter(Boolean).join(' · ')}
                  </Text>
                </Pressable>
              ))
            ) : (
              <Text color={theme.textMuted} fontSize={14}>
                None yet.
              </Text>
            )}
            <Button small variant="secondary" title="Log another pitch" onPress={() => navigation.push('LogOutreach', { contactId: id })} />
          </Card>

          <Card title="Notes">
            {c.notes ? (
              <Text color={theme.textSecondary} fontSize={14}>
                {c.notes}
              </Text>
            ) : null}
            <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Button small variant="secondary" title={c.notes ? 'Edit notes' : 'Add notes'} onPress={() => edit('notes', 'Notes')} />
              <Button small variant="ghost" title={c.role === 'agency_recruiter' ? 'Moved to another agency' : 'Change company'} onPress={() => edit('companyName', 'Company')} />
            </View>
          </Card>
        </>
      ) : null}
    </Screen>
  )
}
