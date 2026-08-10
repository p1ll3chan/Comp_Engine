export type EngineDomain = 'fea' | 'cnc'
export type Dimension = '1d' | '2d' | '3d'

export interface SimulationRequest {
  domain: EngineDomain
  dimension: Dimension
  input_data: Record<string, unknown>
  options?: Record<string, unknown>
}

export interface SimulationResponse {
  status: string
  message: string
  metrics: Record<string, number>
  outputs: Record<string, unknown>
  metadata: Record<string, unknown>
}

export interface BarResults {
  displacements: number[]
  reactions: number[]
  stiffness_matrix: number[][]
  force_vector: number[]
}
