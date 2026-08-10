import { request } from './client'
import type { SimulationRequest, SimulationResponse } from '../types/api'

export function runSimulation(payload: SimulationRequest) {
  return request<SimulationResponse>('/run', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}
