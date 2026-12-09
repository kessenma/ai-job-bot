import { useColorScheme } from 'nitro-ui-renderer'

const dark = {
  background: '#0f0f23',
  card: '#1a1a2e',
  cardPressed: '#2a2a4a',
  text: '#ffffff',
  textSecondary: '#cccccc',
  textMuted: '#888888',
  textDim: '#666666',
  border: '#333333',
  inputBg: '#0f0f23',
  primary: '#6366f1',
  primaryLight: '#818cf8',
  success: '#22c55e',
  warning: '#f59e0b',
  error: '#ef4444',
  onPrimary: '#ffffff',
}

export type Theme = typeof dark

const light: Theme = {
  background: '#f8f9fa',
  card: '#ffffff',
  cardPressed: '#e8e9eb',
  text: '#1a1a2e',
  textSecondary: '#555555',
  textMuted: '#777777',
  textDim: '#999999',
  border: '#e0e0e0',
  inputBg: '#f0f1f3',
  primary: '#6366f1',
  primaryLight: '#818cf8',
  success: '#16a34a',
  warning: '#d97706',
  error: '#dc2626',
  onPrimary: '#ffffff',
}

/** The app follows the system appearance, like the React Native app did. */
export function useTheme(): Theme {
  return useColorScheme() === 'light' ? light : dark
}
