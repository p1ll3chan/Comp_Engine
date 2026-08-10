import { request } from './client'

export type EngineRegistry = Record<string, string>

export function getEngines() {
  return request<EngineRegistry>('/engines')
}

export function getHealth() {
  return request<{ status: string }>('/health')
}
