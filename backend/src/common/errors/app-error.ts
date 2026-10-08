import { HttpException, HttpStatus } from '@nestjs/common'

/** Stable, machine-readable error codes returned in `error.code`. */
export const ErrorCode = {
  BAD_REQUEST: 'BAD_REQUEST',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  UNSUPPORTED_MEDIA_TYPE: 'UNSUPPORTED_MEDIA_TYPE',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode]

export interface ErrorDetail {
  path?: string
  message: string
}

export interface ErrorBody {
  success: false
  error: { code: string; message: string; details: ErrorDetail[]; requestId?: string }
}

/** Throw this from services/controllers for any expected failure. The global filter renders it. */
export class AppError extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: string,
    message: string,
    readonly details: ErrorDetail[] = [],
  ) {
    super(message, status)
  }

  static badRequest(message = 'Bad request', details?: ErrorDetail[]) {
    return new AppError(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, message, details)
  }
  static unauthorized(message = 'Authentication required') {
    return new AppError(HttpStatus.UNAUTHORIZED, ErrorCode.UNAUTHORIZED, message)
  }
  static forbidden(message = 'You do not have permission to do that') {
    return new AppError(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, message)
  }
  static notFound(message = 'Not found') {
    return new AppError(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, message)
  }
  static conflict(message = 'Conflict', details?: ErrorDetail[]) {
    return new AppError(HttpStatus.CONFLICT, ErrorCode.CONFLICT, message, details)
  }
  static validation(details: ErrorDetail[], message = 'Invalid request') {
    return new AppError(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.VALIDATION_ERROR, message, details)
  }
}
