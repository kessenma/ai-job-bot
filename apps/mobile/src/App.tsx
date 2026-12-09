import { Platform } from 'nitro-ui-core'
import { createBottomTabNavigator, createStackNavigator, NavigationContainer } from 'nitro-ui-navigation'
import briefcase from './assets/icons/briefcase.svg'
import envelope from './assets/icons/envelope-simple.svg'
import gear from './assets/icons/gear-six.svg'
import table from './assets/icons/table.svg'
import { JobsScreen } from './screens/JobsScreen'
import { PlaceholderScreen } from './screens/PlaceholderScreen'
import { EmailScanScreen } from './screens/EmailScanScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { SheetsScreen } from './screens/SheetsScreen'

type Tabs = { JobsTab: undefined; SheetsTab: undefined; EmailTab: undefined; SettingsTab: undefined }
type JobsStack = { Jobs: undefined }
type SheetsStack = { Sheets: undefined }
type EmailStack = { EmailScan: undefined }
type SettingsStack = { Settings: undefined }

const Tab = createBottomTabNavigator<Tabs>()
const JobsStackNav = createStackNavigator<JobsStack>()
const SheetsStackNav = createStackNavigator<SheetsStack>()
const EmailStackNav = createStackNavigator<EmailStack>()
const SettingsStackNav = createStackNavigator<SettingsStack>()

function JobsTab() {
  return (
    <JobsStackNav.Navigator>
      <JobsStackNav.Screen name="Jobs" component={JobsScreen} options={{ title: 'Jobs' }} />
    </JobsStackNav.Navigator>
  )
}

function SheetsTab() {
  return (
    <SheetsStackNav.Navigator>
      <SheetsStackNav.Screen name="Sheets" component={SheetsScreen} options={{ title: 'Google Sheets' }} />
    </SheetsStackNav.Navigator>
  )
}
function EmailTab() {
  return (
    <EmailStackNav.Navigator>
      <EmailStackNav.Screen name="EmailScan" component={EmailScanScreen} options={{ title: 'Email Scanner' }} />
    </EmailStackNav.Navigator>
  )
}
function SettingsTab() {
  return (
    <SettingsStackNav.Navigator>
      <SettingsStackNav.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings' }} />
    </SettingsStackNav.Navigator>
  )
}

export function App() {
  return (
    <NavigationContainer>
      <Tab.Navigator>
        <Tab.Screen name="JobsTab" component={JobsTab} options={{ title: 'Jobs', tabBarIcon: Platform.select({ ios: { sfSymbol: 'briefcase' }, android: briefcase }) }} />
        <Tab.Screen name="SheetsTab" component={SheetsTab} options={{ title: 'Sheets', tabBarIcon: Platform.select({ ios: { sfSymbol: 'tablecells' }, android: table }) }} />
        <Tab.Screen name="EmailTab" component={EmailTab} options={{ title: 'Email', tabBarIcon: Platform.select({ ios: { sfSymbol: 'envelope' }, android: envelope }) }} />
        <Tab.Screen name="SettingsTab" component={SettingsTab} options={{ title: 'Settings', tabBarIcon: Platform.select({ ios: { sfSymbol: 'gearshape' }, android: gear }) }} />
      </Tab.Navigator>
    </NavigationContainer>
  )
}
