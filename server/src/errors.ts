export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export const badRequest = (message: string) => new ApiError(400, 'invalid_input', message)
export const notFound = () => new ApiError(404, 'not_found', 'Не найдено')
export const conflict = (code: string, message: string) => new ApiError(409, code, message)
