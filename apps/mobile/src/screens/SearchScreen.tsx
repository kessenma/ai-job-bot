import { useState } from 'react'
import { Text, View } from 'nitro-ui-renderer'
import { addToTracker, dryRun, searchJobBoards } from '../api/apply'
import type { JobSpyResult } from '../lib/shared'
import { Button, Card, Chip, Field, Screen, alert, errorMessage, useTheme } from '../ui'

const SITES = [
  { id: 'indeed', label: 'Indeed' },
  { id: 'linkedin', label: 'LinkedIn' },
  { id: 'glassdoor', label: 'Glassdoor' },
  { id: 'zip_recruiter', label: 'ZipRecruiter' },
  { id: 'google', label: 'Google' },
]
const COUNTS = [15, 30, 50]
// JobSpy country names. Without one the server searched the US.
const COUNTRIES = [
  { id: 'germany', label: 'Germany' },
  { id: 'austria', label: 'Austria' },
  { id: 'switzerland', label: 'Switzerland' },
  { id: 'netherlands', label: 'Netherlands' },
  { id: 'usa', label: 'USA' },
]

function salary(result: JobSpyResult): string | null {
  if (result.salaryMin == null && result.salaryMax == null) return null
  const parts = [result.salaryMin, result.salaryMax].filter(v => v != null).map(v => Math.round(Number(v)).toLocaleString())
  return `${parts.join(' – ')} ${result.salaryCurrency ?? ''}${result.salaryInterval ? ` / ${result.salaryInterval}` : ''}`.trim()
}

function ResultCard({ result }: { result: JobSpyResult }) {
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
      await dryRun({ jobUrl: result.jobUrl, company: result.company, role: result.title })
      setState('queued')
    } catch (error) {
      setState('added')
      await alert('Dry run failed', errorMessage(error))
    }
  }

  const pay = salary(result)
  return (
    <View layout={{ padding: 14, gap: 6 }} style={{ background: theme.card, cornerRadius: 8 }}>
      <Text color={theme.text} fontSize={16} fontWeight="semibold">
        {result.title}
      </Text>
      <Text color={theme.textSecondary} fontSize={14}>
        {[result.company, result.location].filter(Boolean).join(' · ')}
      </Text>
      <Text color={theme.textMuted} fontSize={12}>
        {[result.site, result.datePosted, result.isRemote ? 'remote' : null, pay].filter(Boolean).join(' · ')}
      </Text>
      <View layout={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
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
            <Button small title="Add and dry run" loading={state === 'queueing'} disabled={state === 'adding'} onPress={addAndDryRun} />
          </>
        )}
      </View>
    </View>
  )
}

export function SearchScreen() {
  const theme = useTheme()
  const [term, setTerm] = useState('')
  const [location, setLocation] = useState('')
  const [sites, setSites] = useState<string[]>(['indeed', 'linkedin'])
  const [country, setCountry] = useState('germany')
  const [remote, setRemote] = useState(false)
  const [count, setCount] = useState(15)
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<JobSpyResult[] | null>(null)

  function toggleSite(id: string) {
    setSites(current => (current.includes(id) ? current.filter(site => site !== id) : [...current, id]))
  }

  async function search() {
    if (!term.trim()) {
      await alert('What to search for?', 'Enter a job title or keywords.')
      return
    }
    if (sites.length === 0) {
      await alert('Pick a job board', 'Choose at least one site to search.')
      return
    }
    setSearching(true)
    try {
      const found = await searchJobBoards({
        sites,
        searchTerm: term.trim(),
        location: location.trim() || undefined,
        isRemote: remote,
        resultsWanted: count,
        country,
      })
      setResults(found.results)
    } catch (error) {
      await alert('Search failed', errorMessage(error))
    } finally {
      setSearching(false)
    }
  }

  return (
    <Screen>
      <Card title="Search job boards">
        <Field label="Job title or keywords" placeholder="React Native developer" onChange={setTerm} />
        <Field label="Location (optional)" placeholder="Berlin" onChange={setLocation} />
        <Text color={theme.textMuted} fontSize={13}>
          Country
        </Text>
        <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {COUNTRIES.map(option => (
            <Chip key={option.id} label={option.label} active={country === option.id} onPress={() => setCountry(option.id)} />
          ))}
        </View>
        <Text color={theme.textMuted} fontSize={13}>
          Sites
        </Text>
        <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {SITES.map(site => (
            <Chip key={site.id} label={site.label} active={sites.includes(site.id)} onPress={() => toggleSite(site.id)} />
          ))}
        </View>
        <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label="Remote only" active={remote} onPress={() => setRemote(value => !value)} />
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
      {results ? (
        <View layout={{ gap: 8 }}>
          <Text color={theme.textMuted} fontSize={13}>
            {results.length === 0 ? 'No jobs found.' : `${results.length} jobs`}
          </Text>
          {results.map(result => (
            <ResultCard key={result.jobUrl} result={result} />
          ))}
        </View>
      ) : null}
    </Screen>
  )
}
