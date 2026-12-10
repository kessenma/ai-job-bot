import { useCallback, useEffect, useState } from 'react'
import { Text, View } from 'nitro-ui-renderer'
import { useNavigation, type StackNavigationProp } from 'nitro-ui-navigation'
import { addCompany, listCompanies, setCompanyWatched, type CompanySummary } from '../api/companies'
import type { CompaniesStack } from '../App'
import { refreshNews } from '../lib/news'
import { platformLabel } from '../lib/platforms'
import { Button, Chip, Pressable, Screen, alert, confirm, errorMessage, prompt, useTheme } from '../ui'

const FILTERS = [
  { id: 'watching', label: 'Watching' },
  { id: 'agencies', label: 'Agencies' },
  { id: 'all', label: 'All' },
] as const

function subtitle(c: CompanySummary): string {
  if (c.kind === 'agency') {
    return [`Agency`, c.trackedJobs ? `${c.trackedJobs} role${c.trackedJobs === 1 ? '' : 's'}` : null, c.contacts ? `${c.contacts} contact${c.contacts === 1 ? '' : 's'}` : null]
      .filter(Boolean)
      .join(' · ')
  }
  const parts = [c.platform ? platformLabel(c.platform) : null]
  if (c.watched) parts.push(c.lastCheckError ? "Couldn't check" : `${c.openRoles} open`)
  else if (c.platform) parts.push('not watched')
  if (c.trackedJobs) parts.push(`${c.trackedJobs} tracked`)
  return parts.filter(Boolean).join(' · ') || 'No careers page yet'
}

function CompanyRow({ company, onPress }: { company: CompanySummary; onPress: () => void }) {
  const theme = useTheme()
  return (
    <Pressable onPress={onPress} layout={{ padding: 14, gap: 3 }} style={{ background: theme.card, cornerRadius: 8 }}>
      <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View layout={{ flex: 1 }}>
          <Text color={theme.text} fontSize={16} fontWeight="semibold">
            {company.name}
          </Text>
        </View>
        {company.newRoles ? (
          <Text color={theme.success} fontSize={13} fontWeight="semibold">
            {`${company.newRoles} new`}
          </Text>
        ) : null}
      </View>
      <Text color={company.lastCheckError ? theme.warning : theme.textMuted} fontSize={13}>
        {subtitle(company)}
      </Text>
    </Pressable>
  )
}

export function CompaniesScreen() {
  const theme = useTheme()
  const navigation = useNavigation<StackNavigationProp<CompaniesStack>>()
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('watching')
  const [companies, setCompanies] = useState<CompanySummary[] | null>(null)
  const [adding, setAdding] = useState(false)

  const load = useCallback(async () => {
    try {
      setCompanies(await listCompanies(filter))
    } catch (error) {
      setCompanies([])
      await alert('Could not load companies', errorMessage(error))
    }
  }, [filter])

  useEffect(() => {
    load()
  }, [load])
  useEffect(() => navigation.addListener('focus', () => load()), [navigation, load])

  async function add() {
    const input = await prompt('Add company', {
      message: 'A name, or a link to its careers page (Personio, Greenhouse, Lever, Ashby, Recruitee, Workable, SmartRecruiters).',
      placeholder: 'acme.jobs.personio.de',
      keyboard: 'url',
      confirmText: 'Add',
    })
    if (!input?.trim()) return
    setAdding(true)
    try {
      const added = await addCompany(input)
      if (added.board && (await confirm('Watch for new openings?', `Check its ${platformLabel(added.board.platform)} page every day and show new openings that match your keywords.`, 'Watch'))) {
        const result = await setCompanyWatched(added.id, true)
        if (result.error) await alert("Couldn't check the careers page", result.error)
      } else if (!added.board && /[./]/.test(input)) {
        await alert('Saved without watching', "That link isn't on a careers platform the app can read. The company is saved with the link.")
      }
      await load()
      refreshNews()
      navigation.push('Company', { id: added.id })
    } catch (error) {
      await alert('Could not add', errorMessage(error))
    } finally {
      setAdding(false)
    }
  }

  return (
    <Screen loading={companies === null}>
      <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {FILTERS.map(f => (
          <Chip key={f.id} label={f.label} active={filter === f.id} onPress={() => setFilter(f.id)} />
        ))}
      </View>
      <Button title="Add company" onPress={add} loading={adding} />
      {companies && companies.length === 0 ? (
        <Text color={theme.textMuted} fontSize={14}>
          {filter === 'watching'
            ? 'Not watching any companies yet. Add one by its careers page link, and new openings show up here and in Find.'
            : filter === 'agencies'
              ? 'No agencies yet. They are added when you save an agency ad or log a recruiter.'
              : 'No companies yet.'}
        </Text>
      ) : null}
      <View layout={{ gap: 8 }}>
        {(companies ?? []).map(c => (
          <CompanyRow key={c.id} company={c} onPress={() => navigation.push('Company', { id: c.id })} />
        ))}
      </View>
    </Screen>
  )
}
