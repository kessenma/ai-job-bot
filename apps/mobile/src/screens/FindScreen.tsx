import { useEffect, useState } from 'react'
import { Linking } from 'nitro-ui-core'
import { Text, View } from 'nitro-ui-renderer'
import { addToTracker, dryRun, listJobSources, searchJobBoards, type JobSourceInfo } from '../api/apply'
import { markFeedSeen } from '../api/companies'
import { jobBadges } from '../lib/jobBadges'
import { refreshNews, useNews } from '../lib/news'
import { RoleRow } from './CompanyScreen'
import { loadPrefs } from '../lib/prefs'
import type { JobSpyResult } from '../lib/shared'
import { Badge, Button, Card, Chip, Field, Pressable, Screen, alert, errorMessage, useTheme } from '../ui'

const COUNTS = [15, 30, 50]
// JobSpy country names; only the scraped boards use it. The German sources always search Germany.
const COUNTRIES = [
  { id: 'germany', label: 'Germany' },
  { id: 'austria', label: 'Austria' },
  { id: 'switzerland', label: 'Switzerland' },
  { id: 'netherlands', label: 'Netherlands' },
  { id: 'usa', label: 'USA' },
]
const SITE_LABELS: Record<string, string> = {
  indeed: 'Indeed',
  linkedin: 'LinkedIn',
  glassdoor: 'Glassdoor',
  google: 'Google',
  zip_recruiter: 'ZipRecruiter',
}
const SOURCE_LABELS: Record<string, string> = {
  arbeitsagentur: 'Arbeitsagentur',
  arbeitnow: 'Arbeitnow',
  himalayas: 'Himalayas',
  ...SITE_LABELS,
}

function open(url: string | null | undefined) {
  if (url) Linking.openURL(url).catch(() => undefined)
}

function ResultCard({ result, blueCardCheck }: { result: JobSpyResult; blueCardCheck: boolean }) {
  const theme = useTheme()
  const [state, setState] = useState<'idle' | 'adding' | 'added' | 'queueing' | 'queued'>('idle')

  async function add() {
    setState('adding')
    try {
      const saved = await addToTracker(result)
      setState('added')
      if (saved.duplicate) await alert('Already tracked', `${result.company} is already in your jobs.`)
    } catch (error) {
      setState('idle')
      await alert('Could not add', errorMessage(error))
    }
  }

  async function addAndDryRun() {
    setState('queueing')
    try {
      await addToTracker(result)
      await dryRun({ jobUrl: result.applyUrl || result.jobUrl, company: result.company, role: result.title })
      setState('queued')
    } catch (error) {
      setState('added')
      await alert('Dry run failed', errorMessage(error))
    }
  }

  const badges = jobBadges(result, { blueCardCheck })
  const source = SOURCE_LABELS[result.source ?? result.site] ?? result.site
  const also = (result.alsoOn ?? []).map(id => SOURCE_LABELS[id] ?? id)
  return (
    <View layout={{ padding: 14, gap: 6 }} style={{ background: theme.card, cornerRadius: 8 }}>
      <Text color={theme.text} fontSize={16} fontWeight="semibold">
        {result.title}
      </Text>
      <Text color={theme.textSecondary} fontSize={14}>
        {[result.agency ? `${result.company} (agency, client not named)` : result.company, result.location].filter(Boolean).join(' · ')}
      </Text>
      {badges.length ? (
        <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {badges.map(badge => (
            <Badge key={badge.label} label={badge.label} tone={badge.tone} />
          ))}
        </View>
      ) : null}
      <Pressable onPress={() => open(result.sourceUrl || result.jobUrl)} layout={{ paddingVertical: 2 }}>
        <Text color={theme.textMuted} fontSize={12}>
          {[`via ${source}${result.source === 'jobspy' ? ' (scraped)' : ''} ↗`, also.length ? `also on ${also.join(', ')}` : null, result.datePosted]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </Pressable>
      <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
        {state === 'queued' ? (
          <Text color={theme.success} fontSize={13}>
            In the Apply tab for review
          </Text>
        ) : (
          <>
            <Button
              small
              variant="secondary"
              title={state === 'added' ? 'Added' : 'Add'}
              disabled={state !== 'idle'}
              loading={state === 'adding'}
              onPress={add}
            />
            <Button small variant="secondary" title="Open ad" onPress={() => open(result.applyUrl || result.jobUrl)} />
            {result.agency ? null : (
              <Button small title="Add and dry run" loading={state === 'queueing'} disabled={state === 'adding'} onPress={addAndDryRun} />
            )}
          </>
        )}
      </View>
    </View>
  )
}

export function FindScreen() {
  const theme = useTheme()
  const [sources, setSources] = useState<JobSourceInfo[] | null>(null)
  const [term, setTerm] = useState('')
  const [location, setLocation] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [country, setCountry] = useState('germany')
  const [remote, setRemote] = useState(false)
  const [hideAgencies, setHideAgencies] = useState(false)
  const [englishOnly, setEnglishOnly] = useState(false)
  const [count, setCount] = useState(30)
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<JobSpyResult[] | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [prefs] = useState(loadPrefs)
  const news = useNews()
  const [showAllNews, setShowAllNews] = useState(false)

  async function clearNews() {
    try {
      await markFeedSeen('all')
      await refreshNews()
    } catch (error) {
      await alert('Could not update', errorMessage(error))
    }
  }

  useEffect(() => {
    listJobSources()
      .then(list => {
        setSources(list)
        setPicked(list.filter(s => s.defaultOn).map(s => s.id))
      })
      .catch(async error => {
        setSources([])
        await alert('Could not load job sources', errorMessage(error))
      })
  }, [])

  const legal = (sources ?? []).filter(s => !s.sites)
  const scrapedSites = (sources ?? []).flatMap(s => s.sites ?? [])
  const usesScraped = picked.some(id => scrapedSites.includes(id))

  function toggle(id: string) {
    setPicked(current => (current.includes(id) ? current.filter(x => x !== id) : [...current, id]))
  }

  async function search() {
    if (!term.trim()) {
      await alert('What to search for?', 'Enter a job title or keywords.')
      return
    }
    if (picked.length === 0) {
      await alert('Pick a source', 'Choose at least one place to search.')
      return
    }
    setSearching(true)
    try {
      const found = await searchJobBoards({
        sites: picked,
        searchTerm: term.trim(),
        location: location.trim() || undefined,
        isRemote: remote,
        resultsWanted: count,
        country,
        hideAgencies,
        englishOnly,
      })
      setResults(found.results)
      setErrors(found.errors ?? {})
    } catch (error) {
      await alert('Search failed', errorMessage(error))
    } finally {
      setSearching(false)
    }
  }

  return (
    <Screen loading={sources === null}>
      {news.count ? (
        <Card title={`New at watched companies (${news.count})`}>
          {(showAllNews ? news.items : news.items.slice(0, 3)).map(item => (
            <RoleRow key={item.id} role={item} onAdded={refreshNews} />
          ))}
          <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {news.items.length > 3 && !showAllNews ? <Button small variant="secondary" title={`Show all ${news.items.length}`} onPress={() => setShowAllNews(true)} /> : null}
            <Button small variant="ghost" title="Mark all as seen" onPress={clearNews} />
          </View>
        </Card>
      ) : null}
      <Card title="Find jobs">
        <Field label="Job title or keywords" placeholder="React Native" onChange={setTerm} />
        <Field label="City (optional)" placeholder="Berlin" onChange={setLocation} />
        <Text color={theme.textMuted} fontSize={13}>
          Sources
        </Text>
        <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {legal.map(source => (
            <Chip key={source.id} label={source.label} active={picked.includes(source.id)} onPress={() => toggle(source.id)} />
          ))}
        </View>
        {scrapedSites.length ? (
          <>
            <Text color={theme.textMuted} fontSize={13}>
              Scraped boards
            </Text>
            <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {scrapedSites.map(site => (
                <Chip key={site} label={SITE_LABELS[site] ?? site} active={picked.includes(site)} onPress={() => toggle(site)} />
              ))}
            </View>
          </>
        ) : null}
        {usesScraped ? (
          <>
            <Text color={theme.textMuted} fontSize={13}>
              Country for scraped boards
            </Text>
            <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {COUNTRIES.map(option => (
                <Chip key={option.id} label={option.label} active={country === option.id} onPress={() => setCountry(option.id)} />
              ))}
            </View>
          </>
        ) : null}
        <Text color={theme.textMuted} fontSize={13}>
          Filters
        </Text>
        <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label="Hide agencies" active={hideAgencies} onPress={() => setHideAgencies(value => !value)} />
          <Chip label="English ads only" active={englishOnly} onPress={() => setEnglishOnly(value => !value)} />
          <Chip label="Remote only" active={remote} onPress={() => setRemote(value => !value)} />
        </View>
        <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {COUNTS.map(value => (
            <Chip key={value} label={`${value} results`} active={count === value} onPress={() => setCount(value)} />
          ))}
        </View>
        <Button title="Search" onPress={search} loading={searching} />
        {searching ? (
          <Text color={theme.textMuted} fontSize={12}>
            Searching on the server. This can take a minute.
          </Text>
        ) : null}
      </Card>
      {Object.keys(errors).length ? (
        <Text color={theme.warning} fontSize={13}>
          {`Couldn't search ${Object.keys(errors).map(id => SOURCE_LABELS[id] ?? id).join(', ')}. Showing the rest.`}
        </Text>
      ) : null}
      {results ? (
        <View layout={{ gap: 8 }}>
          <Text color={theme.textMuted} fontSize={13}>
            {results.length === 0 ? 'No jobs found.' : `${results.length} jobs`}
          </Text>
          {results.map(result => (
            <ResultCard key={`${result.source ?? result.site}:${result.sourceRef ?? result.jobUrl}`} result={result} blueCardCheck={prefs.blueCardCheck} />
          ))}
        </View>
      ) : null}
    </Screen>
  )
}
