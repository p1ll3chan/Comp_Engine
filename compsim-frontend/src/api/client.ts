const API_BASE_URL = import.meta.env.VITE_COMPSIM_API_URL?.replace(/\/$/, '') ?? ''

export class ApiError extends Error {
  readonly status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: { 'Content-Type': 'application/json', ...init?.headers },
      ...init,
    })
  } catch {
    throw new ApiError('CompSim API is not reachable. Start FastAPI or continue in demo mode.')
  }

  if (!response.ok) {
    const detail = await response.text()
    throw new ApiError(detail || `Request failed (${response.status})`, response.status)
  }
  return response.json() as Promise<T>
}
