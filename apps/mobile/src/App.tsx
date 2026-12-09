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
import search from './assets/icons/magnifying-glass.svg'
import table from './assets/icons/table.svg'
import type { JobLead } from './lib/shared'
import { loadSession, type Session } from './lib/session'
import { ApplyScreen } from './screens/ApplyScreen'
import { ConnectScreen } from './screens/ConnectScreen'
import { EmailScanScreen } from './screens/EmailScanScreen'
import { JobDetailScreen } from './screens/JobDetailScreen'
import { JobsScreen } from './screens/JobsScreen'
import { SearchScreen } from './screens/SearchScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { SheetsScreen } from './screens/SheetsScreen'

type Tabs = { JobsTab: undefined; SearchTab: undefined; ApplyTab: undefined; SheetsTab: undefined; SettingsTab: undefined }
export type JobsStack = { Jobs: undefined; JobDetail: { job: JobLead } }
type SettingsStack = { Settings: undefined; EmailScan: undefined }

const Tab = createBottomTabNavigator<Tabs>()
const JobsNav = createStackNavigator<JobsStack>()
const SearchNav = createStackNavigator<{ Search: undefined }>()
const ApplyNav = createStackNavigator<{ Apply: undefined }>()
const SheetsNav = createStackNavigator<{ Sheets: undefined }>()
const SettingsNav = createStackNavigator<SettingsStack>()

function JobsTab() {
  return (
    <JobsNav.Navigator>
      <JobsNav.Screen name="Jobs" component={JobsScreen} options={{ title: 'Jobs' }} />
      <JobsNav.Screen name="JobDetail" component={JobDetailScreen} options={{ title: 'Job' }} />
    </JobsNav.Navigator>
  )
}

function SearchTab() {
  return (
    <SearchNav.Navigator>
      <SearchNav.Screen name="Search" component={SearchScreen} options={{ title: 'Search' }} />
    </SearchNav.Navigator>
  )
}

function ApplyTab() {
  return (
    <ApplyNav.Navigator>
      <ApplyNav.Screen name="Apply" component={ApplyScreen} options={{ title: 'Apply' }} />
    </ApplyNav.Navigator>
  )
}

function SheetsTab() {
  return (
    <SheetsNav.Navigator>
      <SheetsNav.Screen name="Sheets" component={SheetsScreen} options={{ title: 'Google Sheets' }} />
    </SheetsNav.Navigator>
  )
}

function SettingsHome() {
  const navigation = useNavigation<StackNavigationProp<SettingsStack>>()
  return <SettingsScreen onOpenEmailScan={() => navigation.push('EmailScan')} />
}

function SettingsTab() {
  return (
    <SettingsNav.Navigator>
      <SettingsNav.Screen name="Settings" component={SettingsHome} options={{ title: 'Settings' }} />
      <SettingsNav.Screen name="EmailScan" component={EmailScanScreen} options={{ title: 'Email scan' }} />
    </SettingsNav.Navigator>
  )
}

type TabIcon = NonNullable<ComponentProps<typeof Tab.Screen>['options']> extends infer O
  ? O extends { tabBarIcon?: infer I } ? I : never
  : never

const icon = (sfSymbol: string, android: typeof briefcase) =>
  Platform.select({ ios: { sfSymbol }, android }) as TabIcon

function MainTabs() {
  return (
    <Tab.Navigator>
      <Tab.Screen name="JobsTab" component={JobsTab} options={{ title: 'Jobs', tabBarIcon: icon('briefcase', briefcase) }} />
      <Tab.Screen name="SearchTab" component={SearchTab} options={{ title: 'Search', tabBarIcon: icon('magnifyingglass', search) }} />
      <Tab.Screen name="ApplyTab" component={ApplyTab} options={{ title: 'Apply', tabBarIcon: icon('checkmark.circle', check) }} />
      <Tab.Screen name="SheetsTab" component={SheetsTab} options={{ title: 'Sheets', tabBarIcon: icon('tablecells', table) }} />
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
