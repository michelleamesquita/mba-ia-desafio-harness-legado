// Erros de regra de negócio. Não sabem nada de HTTP: quem traduz o código em status é a camada http.
export type ErrorCode =
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'validation_error'
  | 'invalid_transition'
  | 'file_too_large'
  | 'unsupported_type'

export class AppError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
  ) {
    super(message)
  }
}
