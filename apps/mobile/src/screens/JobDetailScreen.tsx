import { useState } from 'react'
import { Linking } from 'nitro-ui-core'
import { Text, View } from 'nitro-ui-renderer'
import { dryRun } from '../api/apply'
import type { JobLead } from '../lib/shared'
import { jobBadges } from '../lib/jobBadges'
import { loadPrefs } from '../lib/prefs'
import { Badge, Button, Card, Screen, alert, errorMessage, useTheme } from '../ui'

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

export function JobDetailScreen({ route }: { route: { params: { job: JobLead } } }) {
  const theme = useTheme()
  const { job } = route.params
  const [busy, setBusy] = useState(false)
  const url = job.jobUrl || job.sourceUrl || ''
  const badges = jobBadges({ ...job, agency: job.viaCompanyId != null && job.companyId == null }, loadPrefs())

  async function startDryRun() {
    setBusy(true)
    try {
      await dryRun({ jobUrl: url, company: job.company, role: job.role, jobId: job.id })
      await alert('Ready to review', 'The form was filled but not sent. Review it in the Apply tab.')
    } catch (error) {
      await alert('Dry run failed', errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen>
      <View layout={{ gap: 4 }}>
        <Text color={theme.text} fontSize={22} fontWeight="bold">
          {job.role || 'Untitled role'}
        </Text>
        <Text color={theme.textSecondary} fontSize={17}>
          {job.company}
        </Text>
      </View>
      {badges.length ? (
        <View layout={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {badges.map(badge => (
            <Badge key={badge.label} label={badge.label} tone={badge.tone} />
          ))}
        </View>
      ) : null}
      <Card>
        <Row label="Location" value={job.location} />
        <Row label="Status" value={job.applicationStatus} />
        <Row label="Platform" value={job.atsPlatform} />
        <Row label="Fit score" value={job.suitabilityScore != null ? `${job.suitabilityScore}/10` : null} />
        <Row label="Why" value={job.suitabilityReason} />
        <Row label="Found on" value={job.source} />
        <Row label="Added" value={job.date} />
      </Card>
      {url ? (
        <View layout={{ gap: 10 }}>
          <Button title="Open posting" variant="secondary" onPress={() => Linking.openURL(url).catch(() => undefined)} />
          <Button title="Dry run application" onPress={startDryRun} loading={busy} />
          <Text color={theme.textDim} fontSize={12}>
            A dry run fills the form on the server without sending it. It can take a minute or two.
          </Text>
        </View>
      ) : (
        <Text color={theme.textMuted}>This job has no link.</Text>
      )}
    </Screen>
  )
}
