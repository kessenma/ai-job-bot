import { call, runTask } from './rpc'

interface LlmHealthResponse {
  connected: boolean
  status: string
  model_loaded?: boolean
  active_model?: string | null
  memory_usage?: Record<string, number>
}

export interface ModelStatusInfo {
  id: string
  name: string
  size_gb: number
  downloaded: boolean
  active: boolean
  status: 'idle' | 'downloading' | 'loading' | 'ready' | 'error'
  download_progress: number // 0-100
  current_step: string
  error?: string | null
}

interface ModelsStatusResponse {
  models: ModelStatusInfo[]
  current_model: string | null
}

interface SwitchModelResponse {
  ok: boolean
  model: string
  status: 'downloading' | 'loading' | 'ready'
}

export function getLlmHealth(): Promise<LlmHealthResponse> {
  return call<LlmHealthResponse>('getLlmStatus')
}

export function getLlmModels(): Promise<ModelsStatusResponse> {
  return call<ModelsStatusResponse>('getLlmModels')
}

/** Downloading and loading a model can take minutes, so it runs as a server task. */
export function switchLlmModel(modelId: string): Promise<SwitchModelResponse> {
  return runTask<SwitchModelResponse>('switchLlmModel', { modelId }, 5000)
}

export function deleteLlmModel(modelId: string): Promise<{ ok: boolean; model_id: string; message: string }> {
  return call('deleteLlmModel', { modelId })
}
