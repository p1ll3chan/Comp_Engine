import { runSimulation } from './simulations'
import type { SimulationResponse } from '../types/api'

export function optimizeToolpath(gcodeText: string, method: 'greedy' | 'tsp' | 'hybrid'): Promise<SimulationResponse> {
  return runSimulation({
    domain: 'cnc',
    dimension: '2d',
    input_data: { gcode_text: gcodeText, optimization_method: method },
  })
}
