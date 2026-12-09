import { createFileRoute } from '@tanstack/react-router'
import { callMobileFunction } from '#/lib/mobile-api.server.ts'

export const Route = createFileRoute('/api/mobile/fn/$name')({
  server: {
    handlers: {
      POST: ({ request, params }) => callMobileFunction(params.name, request),
    },
  },
})
