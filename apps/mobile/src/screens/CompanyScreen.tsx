import { useCallback, useEffect, useState } from 'react'
import { Linking } from 'nitro-ui-core'
import { Text, View } from 'nitro-ui-renderer'
import { useNavigation, type StackNavigationProp } from 'nitro-ui-navigation'
import {
  addFeedItemToTracker,
  checkCompanyNow,
  getCompany,
  setCompanyWatched,
  updateCompany,
  type CompanyDetail,
  type FeedItem,
} from '../api/companies'
import { refreshNews } from '../lib/news'
import { platformLabel } from '../lib/platforms'
import { Button, Card, Chip, Pressable, Screen, alert, confirm, errorMessage, prompt, useTheme } from '../ui'

function open(url: string | null | undefined) {
  if (url) Linking.openURL(url).catch(() => undefined)
}

function when(iso: string | null): string {
  if (!iso) return 'never'
  const d = new Date(iso)
  return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
}

export function RoleRow({ role, onAdded }: { role: FeedItem; onAdded?: () => void }) {
  const theme = useTheme()
  const [state, setState] = useState<'idle' | 'adding' | 'added'>('idle')
  async function add() {
    setState('adding')
    try {
      const saved = await addFeedItemToTracker(role.id)
      setState('added')
      if (saved.duplicate) await alert('Already tracked', 'This opening is already in your jobs.')
      onAdded?.()
    } catch (error) {
      setState('idle')
      await alert('Could not add', errorMessage(error))
    }
  }
  return (
    <View layout={{ gap: 4, paddingVertical: 8 }}>
      <Text color={role.matches === false ? theme.textSecondary : theme.text} fontSize={15} fontWeight="semibold">
        {role.title}
      </Text>
      <Text color={theme.textMuted} fontSize={12}>
        {[role.company, role.location, role.remote ? 'remote' : null, role.postedAt?.slice(0, 10)].filter(Boolean).join(' · ')}
      </Text>
      <View layout={{ flexDirection: 'row', gap: 8, marginTop: 2 }}>
        <Button small variant="secondary" title={state === 'added' ? 'Added' : 'Add'} disabled={state !== 'idle'} loading={state === 'adding'} onPress={add} />
        <Button small variant="secondary" title="Open" onPress={() => open(role.url || role.applyUrl)} />
      </View>
    </View>
  )
}

export function CompanyScreen({ route }: { route: { params: { id: number } } }) {
  const theme = useTheme()
  const navigation = useNavigation<StackNavigationProp<{ Contact: { id: number }; JobDetail: { id: number }; LogOutreach: undefined }>>()
  const { id } = route.params
  const [data, setData] = useState<CompanyDetail | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [onlyMatching, setOnlyMatching] = useState(true)

  const load = useCallback(async () => {
    try {
      const detail = await getCompany(id)
      setData(detail)
    } catch (error) {
      await alert('Could not load company', errorMessage(error))
    }
  }, [id, navigation])

  useEffect(() => {
    load()
  }, [load])

  async function run(label: string, work: () => Promise<unknown>) {
    setBusy(label)
    try {
      await work()
      await load()
      refreshNews()
    } catch (error) {
      await alert('Something went wrong', errorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  async function toggleWatch() {
    if (!data) return
    await run('watch', async () => {
      const result = await setCompanyWatched(id, !data.company.watched)
      if (result.error) await alert("Couldn't check the careers page", result.error)
    })
  }

  async function editCareers() {
    const url = await prompt('Careers page', {
      message: 'Link to the company\'s careers page or any job ad on it.',
      defaultValue: data?.company.careersUrl ?? '',
      keyboard: 'url',
      confirmText: 'Save',
    })
    if (url === undefined) return
    await run('careers', () => updateCompany(id, { careersUrl: url.trim() || null }))
  }

  async function editNotes() {
    const notes = await prompt('Notes', { defaultValue: data?.company.notes ?? '', confirmText: 'Save' })
    if (notes === undefined) return
    await run('notes', () => updateCompany(id, { notes }))
  }

  async function toggleKind() {
    if (!data) return
    const toAgency = data.company.kind !== 'agency'
    if (!(await confirm(toAgency ? 'Mark as agency?' : 'Mark as employer?', toAgency ? 'Recruiting and staffing agencies are listed under Agencies.' : 'It will be listed as an employer.'))) return
    await run('kind', () => updateCompany(id, { kind: toAgency ? 'agency' : 'employer' }))
  }

  const c = data?.company
  const roles = (data?.roles ?? []).filter(r => !onlyMatching || r.matches)
  const hidden = (data?.roles.length ?? 0) - roles.length
  return (
    <Screen loading={!data}>
      {c ? (
        <>
          <View layout={{ gap: 4 }}>
            <Text color={theme.text} fontSize={22} fontWeight="bold">
              {c.name}
            </Text>
            <Text color={theme.textMuted} fontSize={14}>
              {[c.kind === 'agency' ? 'Recruiting agency' : 'Employer', data?.board ? platformLabel(data.board.platform) : null, c.city].filter(Boolean).join(' · ')}
            </Text>
          </View>

          {c.kind === 'employer' ? (
            <Card title="Careers page">
              {data?.board ? (
                <>
                  <Text color={theme.textMuted} fontSize={14}>
                    {c.watched
                      ? `Watching. Checked ${when(c.lastCheckedAt)}.`
                      : 'Not watching. Watch it to see new openings in Find and here.'}
                  </Text>
                  {c.lastCheckError ? (
                    <Text color={theme.warning} fontSize={13}>
                      {`Last check failed: ${c.lastCheckError}`}
                    </Text>
                  ) : null}
                  <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    <Button small title={c.watched ? 'Stop watching' : 'Watch'} variant={c.watched ? 'secondary' : 'primary'} loading={busy === 'watch'} onPress={toggleWatch} />
                    {c.watched ? <Button small variant="secondary" title="Check now" loading={busy === 'check'} onPress={() => run('check', () => checkCompanyNow(id))} /> : null}
                    <Button small variant="secondary" title="Open" onPress={() => open(c.careersUrl)} />
                  </View>
                </>
              ) : (
                <Text color={theme.textMuted} fontSize={14}>
                  {c.careersUrl
                    ? 'This careers page isn\'t on a platform the app can read, so it can\'t be watched.'
                    : 'Add a link to its careers page. Personio, Greenhouse, Lever, Ashby, Recruitee, Workable and SmartRecruiters pages can be watched.'}
                </Text>
              )}
              <Button small variant="ghost" title={c.careersUrl ? 'Change link' : 'Add link'} loading={busy === 'careers'} onPress={editCareers} />
            </Card>
          ) : null}

          {data && data.roles.length ? (
            <Card title={`Open roles (${data.roles.length})`}>
              <View layout={{ flexDirection: 'row' }}>
                <Chip label={onlyMatching ? 'Matching your keywords' : 'All roles'} active={onlyMatching} onPress={() => setOnlyMatching(v => !v)} />
              </View>
              {roles.map(role => (
                <RoleRow key={role.id} role={role} onAdded={load} />
              ))}
              {hidden > 0 ? (
                <Text color={theme.textMuted} fontSize={12}>
                  {`${hidden} more that don't match your keywords.`}
                </Text>
              ) : null}
            </Card>
          ) : null}

          <Card title={c.kind === 'agency' ? 'Roles they pitched' : 'Tracked jobs'}>
            {data?.jobs.length ? (
              data.jobs.map(job => (
                <Pressable key={job.id} onPress={() => navigation.push('JobDetail', { id: job.id })} layout={{ gap: 2, paddingVertical: 6 }}>
                  <Text color={theme.text} fontSize={15}>
                    {job.role || 'Untitled role'}
                  </Text>
                  <Text color={theme.textMuted} fontSize={12}>
                    {[job.companyId == null && job.viaCompanyId === id ? `client not named${job.clientHint ? `: ${job.clientHint}` : ''}` : job.company, job.applicationStatus].filter(Boolean).join(' · ')}
                  </Text>
                </Pressable>
              ))
            ) : (
              <Text color={theme.textMuted} fontSize={14}>
                None yet.
              </Text>
            )}
          </Card>

          {data?.contacts.length || c.kind === 'agency' ? (
            <Card title="People">
              {(data?.contacts ?? []).map(person => (
                <Pressable key={person.id} onPress={() => navigation.push('Contact', { id: person.id })} layout={{ paddingVertical: 6 }}>
                  <Text color={theme.primaryLight} fontSize={15}>
                    {`${person.name} ›`}
                  </Text>
                </Pressable>
              ))}
              {c.kind === 'agency' ? <Button small variant="secondary" title="Log a pitch" onPress={() => navigation.push('LogOutreach', undefined)} /> : null}
            </Card>
          ) : null}

          <Card title="Notes">
            {c.notes ? (
              <Text color={theme.textSecondary} fontSize={14}>
                {c.notes}
              </Text>
            ) : null}
            <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Button small variant="secondary" title={c.notes ? 'Edit notes' : 'Add notes'} loading={busy === 'notes'} onPress={editNotes} />
              <Button small variant="ghost" title={c.kind === 'agency' ? 'Not an agency' : 'This is an agency'} loading={busy === 'kind'} onPress={toggleKind} />
            </View>
          </Card>
        </>
      ) : null}
    </Screen>
  )
}
