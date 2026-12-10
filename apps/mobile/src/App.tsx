import { useEffect, useState, type ComponentProps } from 'react'
import { Platform } from 'nitro-ui-core'
import {
  createBottomTabNavigator,
  createStackNavigator,
  NavigationContainer,
  useNavigation,
  type StackNavigationProp,
} from 'nitro-ui-navigation'
import { onSignedOut, setSession } from './api/rpc'
import briefcase from './assets/icons/briefcase.svg'
import check from './assets/icons/check.svg'
import gear from './assets/icons/gear-six.svg'
import buildings from './assets/icons/buildings.svg'
import search from './assets/icons/magnifying-glass.svg'
import type { JobLead } from './lib/shared'
import { loadSession, type Session } from './lib/session'
import { ApplyScreen } from './screens/ApplyScreen'
import { CompaniesScreen } from './screens/CompaniesScreen'
import { CompanyScreen } from './screens/CompanyScreen'
import { ContactScreen } from './screens/ContactScreen'
import { LogOutreachScreen } from './screens/LogOutreachScreen'
import { InterviewFormScreen } from './screens/InterviewFormScreen'
import type { Interview } from './api/contacts'
import { refreshNews, useNews } from './lib/news'
import { ConnectScreen } from './screens/ConnectScreen'
import { EmailScanScreen } from './screens/EmailScanScreen'
import { JobDetailScreen } from './screens/JobDetailScreen'
import { JobsScreen } from './screens/JobsScreen'
import { FindScreen } from './screens/FindScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { SheetsScreen } from './screens/SheetsScreen'

type Tabs = { JobsTab: undefined; FindTab: undefined; CompaniesTab: undefined; ApplyTab: undefined; SettingsTab: undefined }
export type CompaniesStack = { Companies: undefined; Company: { id: number }; Contact: { id: number }; JobDetail: { id?: number; job?: JobLead }; LogOutreach: { contactId?: number } | undefined; InterviewForm: { jobId: number; interview?: Interview } }
export type JobsStack = {
  Jobs: undefined
  JobDetail: { id?: number; job?: JobLead }
  LogOutreach: { contactId?: number } | undefined
  Contact: { id: number }
  Company: { id: number }
  InterviewForm: { jobId: number; interview?: Interview }
}
type SettingsStack = { Settings: undefined; EmailScan: undefined; Sheets: undefined }

const Tab = createBottomTabNavigator<Tabs>()
const JobsNav = createStackNavigator<JobsStack>()
const FindNav = createStackNavigator<{ Find: undefined }>()
const CompaniesNav = createStackNavigator<CompaniesStack>()
const ApplyNav = createStackNavigator<{ Apply: undefined }>()
const SettingsNav = createStackNavigator<SettingsStack>()

function JobsTab() {
  return (
    <JobsNav.Navigator>
      <JobsNav.Screen name="Jobs" component={JobsScreen} options={{ title: 'Jobs' }} />
      <JobsNav.Screen name="JobDetail" component={JobDetailScreen} options={{ title: 'Job' }} />
      <JobsNav.Screen name="LogOutreach" component={LogOutreachScreen} options={{ title: 'Recruiter reached out' }} />
      <JobsNav.Screen name="Contact" component={ContactScreen} options={{ title: 'Contact' }} />
      <JobsNav.Screen name="Company" component={CompanyScreen} options={{ title: 'Company' }} />
      <JobsNav.Screen name="InterviewForm" component={InterviewFormScreen} options={{ title: 'Interview' }} />
    </JobsNav.Navigator>
  )
}

function FindTab() {
  return (
    <FindNav.Navigator>
      <FindNav.Screen name="Find" component={FindScreen} options={{ title: 'Find' }} />
    </FindNav.Navigator>
  )
}

function CompaniesTab() {
  return (
    <CompaniesNav.Navigator>
      <CompaniesNav.Screen name="Companies" component={CompaniesScreen} options={{ title: 'Companies' }} />
      <CompaniesNav.Screen name="Company" component={CompanyScreen} options={{ title: 'Company' }} />
      <CompaniesNav.Screen name="Contact" component={ContactScreen} options={{ title: 'Contact' }} />
      <CompaniesNav.Screen name="JobDetail" component={JobDetailScreen} options={{ title: 'Job' }} />
      <CompaniesNav.Screen name="LogOutreach" component={LogOutreachScreen} options={{ title: 'Recruiter reached out' }} />
      <CompaniesNav.Screen name="InterviewForm" component={InterviewFormScreen} options={{ title: 'Interview' }} />
    </CompaniesNav.Navigator>
  )
}

function ApplyTab() {
  return (
    <ApplyNav.Navigator>
      <ApplyNav.Screen name="Apply" component={ApplyScreen} options={{ title: 'Apply' }} />
    </ApplyNav.Navigator>
  )
}

function SettingsHome() {
  const navigation = useNavigation<StackNavigationProp<SettingsStack>>()
  return <SettingsScreen onOpenEmailScan={() => navigation.push('EmailScan')} onOpenSheets={() => navigation.push('Sheets')} />
}

function SettingsTab() {
  return (
    <SettingsNav.Navigator>
      <SettingsNav.Screen name="Settings" component={SettingsHome} options={{ title: 'Settings' }} />
      <SettingsNav.Screen name="EmailScan" component={EmailScanScreen} options={{ title: 'Email scan' }} />
      <SettingsNav.Screen name="Sheets" component={SheetsScreen} options={{ title: 'Google Sheets' }} />
    </SettingsNav.Navigator>
  )
}

type TabIcon = NonNullable<ComponentProps<typeof Tab.Screen>['options']> extends infer O
  ? O extends { tabBarIcon?: infer I } ? I : never
  : never

const icon = (sfSymbol: string, android: typeof briefcase) =>
  Platform.select({ ios: { sfSymbol }, android }) as TabIcon

function MainTabs() {
  const news = useNews()
  useEffect(() => {
    refreshNews()
    const timer = setInterval(refreshNews, 15 * 60 * 1000)
    return () => clearInterval(timer)
  }, [])
  return (
    <Tab.Navigator>
      <Tab.Screen name="JobsTab" component={JobsTab} options={{ title: 'Jobs', tabBarIcon: icon('briefcase', briefcase) }} />
      <Tab.Screen name="FindTab" component={FindTab} options={{ title: 'Find', tabBarIcon: icon('magnifyingglass', search) }} />
      <Tab.Screen
        name="CompaniesTab"
        component={CompaniesTab}
        options={{ title: 'Companies', tabBarIcon: icon('building.2', buildings), tabBarBadge: news.count ? news.count : undefined }}
      />
      <Tab.Screen name="ApplyTab" component={ApplyTab} options={{ title: 'Apply', tabBarIcon: icon('checkmark.circle', check) }} />
      <Tab.Screen name="SettingsTab" component={SettingsTab} options={{ title: 'Settings', tabBarIcon: icon('gearshape', gear) }} />
    </Tab.Navigator>
  )
}

export function App() {
  const [session, setSessionState] = useState<Session | null>(() => {
    const saved = loadSession()
    setSession(saved)
    return saved
  })

  useEffect(() => onSignedOut(() => setSessionState(null)), [])

  if (!session) {
    return <ConnectScreen onSignedIn={next => setSessionState(next)} />
  }
  return (
    <NavigationContainer>
      <MainTabs />
    </NavigationContainer>
  )
}
