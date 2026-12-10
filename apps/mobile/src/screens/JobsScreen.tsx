import { useCallback, useEffect, useState } from 'react'
import { createListDataSource, List, Text, View, useSafeAreaInsets, type ListRenderers } from 'nitro-ui-renderer'
import { getJobs } from '../api/jobs'
import { ATS_DIFFICULTY, type ATSPlatform, type JobLead } from '../lib/shared'
import { useNavigation, type StackNavigationProp } from 'nitro-ui-navigation'
import type { JobsStack } from '../App'
import { getFollowUps } from '../api/contacts'
import { getUpcomingInterviews, stageLabel, type UpcomingInterview } from '../api/interviews'
import { askOutcome } from './JobDetailScreen'
import { dateTime, day, relativeDay } from '../lib/dates'
import { Button, CenteredSpinner, Chip, Pressable, errorMessage, useTheme, type Theme } from '../ui'

type FollowUp = Awaited<ReturnType<typeof getFollowUps>>[number]

const STATUS_FILTERS = ['all', 'recruiter', 'applied', 'interviewing', 'offer', 'rejected'] as const

type Rows = { job: JobLead; empty: string }

function difficultyColor(theme: Theme, platform: ATSPlatform): string {
  const difficulty = ATS_DIFFICULTY[platform]
  if (difficulty === 'easy') return theme.success
  if (difficulty === 'medium') return theme.warning
  return theme.error
}

function JobRow({ job }: { job: JobLead }) {
  const theme = useTheme()
  const navigation = useNavigation<StackNavigationProp<JobsStack>>()
  return (
    <Pressable
      onPress={() => navigation.push('JobDetail', { id: job.id, job })}
      layout={{ marginHorizontal: 16, marginBottom: 8, padding: 14, gap: 3 }}
      style={{ background: theme.card, cornerRadius: 8 }}
    >
      <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View layout={{ flex: 1 }}>
          <Text color={theme.text} fontSize={16} fontWeight="semibold" numberOfLines={1} iosRenderer="core-text">
            {job.company || 'Unknown company'}
          </Text>
        </View>
        {job.atsPlatform && job.atsPlatform !== 'unknown' ? (
          <View layout={{ paddingHorizontal: 8, paddingVertical: 2 }} style={{ background: difficultyColor(theme, job.atsPlatform), cornerRadius: 4 }}>
            <Text color="#ffffff" fontSize={11} fontWeight="semibold" numberOfLines={1} iosRenderer="core-text">
              {job.atsPlatform}
            </Text>
          </View>
        ) : null}
      </View>
      <Text color={theme.textSecondary} fontSize={14} numberOfLines={2}>
        {job.role}
      </Text>
      {job.location ? (
        <Text color={theme.textMuted} fontSize={12} numberOfLines={1} iosRenderer="core-text">
          {job.location}
        </Text>
      ) : null}
      {job.applicationStatus ? (
        <Text color={theme.primary} fontSize={12} numberOfLines={1} iosRenderer="core-text">
          {job.applicationStatus}
        </Text>
      ) : null}
    </Pressable>
  )
}

const renderers: ListRenderers<Rows> = {
  job: ({ item }) => <JobRow job={item.data} />,
  empty: ({ item }) => <EmptyRow message={item.data} />,
}

function EmptyRow({ message }: { message: string }) {
  const theme = useTheme()
  return (
    <View layout={{ padding: 32 }}>
      <Text color={theme.textMuted} fontSize={14} textAlign="center">
        {message}
      </Text>
    </View>
  )
}

/** "Not Applied" must not count as applied, so negated statuses never match a filter. */
function statusMatches(status: string | undefined, filter: string): boolean {
  const value = (status || '').toLowerCase()
  if (value.startsWith('not ')) return false
  return value.includes(filter)
}

function jobKey(job: JobLead, index: number): string {
  return job.jobUrl || `${job.company}|${job.role}|${index}`
}

export function JobsScreen() {
  const theme = useTheme()
  // Includes the navigation bar: this screen's header is not inside a scroll view.
  const insets = useSafeAreaInsets()
  const [jobs, setJobs] = useState<JobLead[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<string>('all')
  const [rows] = useState(() =>
    createListDataSource<Rows>({
      isContentEqualByType: {
        job: (before, after) => before.data === after.data,
        empty: (before, after) => before.data === after.data,
      },
    }),
  )

  const navigation = useNavigation<StackNavigationProp<JobsStack>>()
  const [followUps, setFollowUps] = useState<FollowUp[]>([])
  const [interviews, setInterviews] = useState<{ upcoming: UpcomingInterview[]; awaitingOutcome: UpcomingInterview[] }>({ upcoming: [], awaitingOutcome: [] })

  const load = useCallback(async () => {
    try {
      const [list, due, iv] = await Promise.all([
        getJobs(),
        getFollowUps().catch(() => [] as FollowUp[]),
        getUpcomingInterviews().catch(() => ({ upcoming: [], awaitingOutcome: [] })),
      ])
      setJobs(list)
      setFollowUps(due)
      setInterviews(iv)
      setError(null)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])
  useEffect(() => navigation.addListener('focus', () => load()), [navigation, load])

  const filtered = jobs.filter(job => filter === 'all' || statusMatches(job.applicationStatus, filter))

  useEffect(() => {
    if (filtered.length === 0) {
      const message = error
        ? `Could not load jobs: ${error}`
        : 'No jobs yet. Add some from Find or a watched company, or log a recruiter\'s pitch.'
      rows.replaceData([{ type: 'empty', key: 'empty', data: message }])
    } else {
      const seen = new Set<string>()
      rows.replaceData(
        filtered.map((job, index) => {
          let key = jobKey(job, index)
          if (seen.has(key)) key = `${key}#${index}`
          seen.add(key)
          return { type: 'job' as const, key, data: job }
        }),
      )
    }
  }, [filtered, error, rows])

  if (loading) return <CenteredSpinner />

  const applied = jobs.filter(job => statusMatches(job.applicationStatus, 'applied')).length

  return (
    <View layout={{ flex: 1 }} style={{ background: theme.background }}>
      <View layout={{ flexDirection: 'row', padding: 16, paddingTop: insets.top + 12, gap: 12 }}>
        <Stat label="Total" value={jobs.length} />
        <Stat label="Applied" value={applied} />
      </View>
      <View layout={{ paddingHorizontal: 16, paddingBottom: 12, gap: 8 }}>
        {interviews.awaitingOutcome.slice(0, 2).map(i => (
          <Pressable
            key={`o${i.id}`}
            onPress={() => {
              askOutcome(i)
                .then(saved => {
                  if (saved) load()
                })
                .catch(() => undefined)
            }}
            layout={{ padding: 12, gap: 2 }}
            style={{ background: theme.card, cornerRadius: 8 }}
          >
            <Text color={theme.warning} fontSize={14} fontWeight="semibold">
              {`How did it go? ${i.company}`}
            </Text>
            <Text color={theme.textMuted} fontSize={12}>
              {[stageLabel(i.stage), dateTime(i.startsAt)].join(' · ')}
            </Text>
          </Pressable>
        ))}
        {interviews.upcoming.slice(0, 3).map(i => (
          <Pressable
            key={`u${i.id}`}
            onPress={() => navigation.push('JobDetail', { id: i.jobId })}
            layout={{ padding: 12, gap: 2 }}
            style={{ background: theme.card, cornerRadius: 8 }}
          >
            <Text color={theme.text} fontSize={14} fontWeight="semibold">
              {`${dateTime(i.startsAt)} · ${i.company}`}
            </Text>
            <Text color={theme.textMuted} fontSize={12}>
              {[stageLabel(i.stage), i.format, i.role].filter(Boolean).join(' · ')}
            </Text>
          </Pressable>
        ))}
        {followUps.slice(0, 3).map(f => (
          <Pressable key={f.id} onPress={() => navigation.push('Contact', { id: f.id })} layout={{ padding: 12, gap: 2 }} style={{ background: theme.card, cornerRadius: 8 }}>
            <Text color={new Date(f.followUpAt) < new Date() ? theme.warning : theme.text} fontSize={14} fontWeight="semibold">
              {`Follow up with ${f.name}${f.companyName ? ` (${f.companyName})` : ''}`}
            </Text>
            <Text color={theme.textMuted} fontSize={12}>
              {[relativeDay(f.followUpAt), f.lastContactAt ? `last contact ${day(f.lastContactAt)}` : null].filter(Boolean).join(' · ')}
            </Text>
          </Pressable>
        ))}
        <Button small variant="secondary" title="A recruiter reached out" onPress={() => navigation.push('LogOutreach', undefined)} />
      </View>
      <View layout={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, paddingBottom: 12, gap: 8 }}>
        {STATUS_FILTERS.map(name => (
          <Chip key={name} label={name.charAt(0).toUpperCase() + name.slice(1)} active={filter === name} onPress={() => setFilter(name)} />
        ))}
      </View>
      <List
        dataSource={rows}
        renderers={renderers}
        layout={{ flex: 1 }}
        estimatedItemSize={96}
        refreshControl={{
          refreshing,
          tintColor: theme.primary,
          onRefresh: () => {
            setRefreshing(true)
            load()
          },
        }}
      />
    </View>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  const theme = useTheme()
  return (
    <View layout={{ flex: 1, padding: 16, alignItems: 'center' }} style={{ background: theme.card, cornerRadius: 8 }}>
      <Text color={theme.text} fontSize={24} fontWeight="bold" numberOfLines={1} iosRenderer="core-text">
        {String(value)}
      </Text>
      <Text color={theme.textMuted} fontSize={12} layout={{ marginTop: 4 }} numberOfLines={1} iosRenderer="core-text">
        {label}
      </Text>
    </View>
  )
}
