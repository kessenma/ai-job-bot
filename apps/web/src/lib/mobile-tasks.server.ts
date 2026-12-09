import { randomUUID } from 'node:crypto'

/**
 * In-memory background tasks for the phone. One web process serves the app, so a map is enough;
 * a restart loses running tasks, and the phone shows that as "not found".
 */

export type TaskStatus = 'running' | 'done' | 'failed'

export interface MobileTask {
  id: string
  name: string
  status: TaskStatus
  startedAt: string
  finishedAt: string | null
  result: unknown
  error: string | null
}

const KEEP_FINISHED_MS = 60 * 60 * 1000
const tasks = new Map<string, MobileTask>()

function prune(now = Date.now()) {
  for (const [id, task] of tasks) {
    if (task.finishedAt && now - new Date(task.finishedAt).getTime() > KEEP_FINISHED_MS) tasks.delete(id)
  }
}

export function createTask(name: string, run: () => Promise<unknown>): MobileTask {
  prune()
  const task: MobileTask = {
    id: randomUUID(),
    name,
    status: 'running',
    startedAt: new Date().toISOString(),
    finishedAt: null,
    result: null,
    error: null,
  }
  tasks.set(task.id, task)
  run().then(
    (result) => {
      task.status = 'done'
      task.result = result ?? null
      task.finishedAt = new Date().toISOString()
    },
    (error: unknown) => {
      task.status = 'failed'
      task.error = error instanceof Error ? error.message : String(error)
      task.finishedAt = new Date().toISOString()
    },
  )
  return { ...task }
}

export function getTask(id: string): MobileTask | null {
  const task = tasks.get(id)
  return task ? { ...task } : null
}
