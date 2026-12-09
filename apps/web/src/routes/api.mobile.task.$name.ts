import { createFileRoute } from '@tanstack/react-router'
import { getMobileTask, startMobileTask } from '#/lib/mobile-api.server.ts'

/** POST /api/mobile/task/<taskName> starts a task. GET /api/mobile/task/<taskId> reads it. */
export const Route = createFileRoute('/api/mobile/task/$name')({
  server: {
    handlers: {
      POST: ({ request, params }) => startMobileTask(params.name, request),
      GET: ({ params }) => getMobileTask(params.name),
    },
  },
})
