import { createStart } from '@tanstack/react-start'
import { requireSession } from './lib/auth-middleware.ts'

export const startInstance = createStart(() => ({
  functionMiddleware: [requireSession],
}))
