import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common'
import type { Request, Response } from 'express'
import { PinoLogger } from 'nestjs-pino'
import { ZodError } from 'zod'
import { AppError, ErrorBody, ErrorCode, ErrorDetail } from '../errors/app-error'

const STATUS_CODE: Record<number, string> = {
  400: ErrorCode.BAD_REQUEST,
  401: ErrorCode.UNAUTHORIZED,
  403: ErrorCode.FORBIDDEN,
  404: ErrorCode.NOT_FOUND,
  409: ErrorCode.CONFLICT,
  413: ErrorCode.PAYLOAD_TOO_LARGE,
  415: ErrorCode.UNSUPPORTED_MEDIA_TYPE,
  422: ErrorCode.VALIDATION_ERROR,
  429: ErrorCode.TOO_MANY_REQUESTS,
  503: ErrorCode.SERVICE_UNAVAILABLE,
}

const SAFE_MESSAGE: Record<number, string> = {
  400: 'Bad request',
  401: 'Authentication required',
  403: 'You do not have permission to do that',
  404: 'Not found',
  409: 'Conflict',
  413: 'Request body is too large',
  415: 'Unsupported content type',
  422: 'Invalid request',
  429: 'Too many requests. Please slow down and try again shortly.',
  503: 'Service temporarily unavailable',
  500: 'Something went wrong. Please try again.',
}

export const zodDetails = (e: ZodError): ErrorDetail[] => e.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))

interface Rendered {
  status: number
  code: string
  message: string
  details: ErrorDetail[]
}

/** Maps any thrown value to the standard error envelope. Pure, so it can be unit-tested. */
export function renderError(exception: unknown): Rendered {
  if (exception instanceof AppError) {
    return { status: exception.getStatus(), code: exception.code, message: exception.message, details: exception.details }
  }
  if (exception instanceof ZodError) {
    return { status: 422, code: ErrorCode.VALIDATION_ERROR, message: SAFE_MESSAGE[422], details: zodDetails(exception) }
  }
  if (exception instanceof HttpException) {
    const status = exception.getStatus()
    // Framework exceptions (unknown route, payload too large, ...). Use our safe text, never internals.
    return { status, code: STATUS_CODE[status] ?? (status >= 500 ? ErrorCode.INTERNAL_ERROR : ErrorCode.BAD_REQUEST), message: SAFE_MESSAGE[status] ?? SAFE_MESSAGE[status >= 500 ? 500 : 400], details: [] }
  }
  // body-parser errors arrive as plain errors with a `status` and `type`.
  const e = exception as { status?: number; statusCode?: number; type?: string; code?: string; name?: string } | undefined
  const bpStatus = e?.status ?? e?.statusCode
  if (bpStatus && bpStatus >= 400 && bpStatus < 500 && typeof e?.type === 'string') {
    const message = e.type === 'entity.parse.failed' ? 'Malformed JSON body' : (SAFE_MESSAGE[bpStatus] ?? SAFE_MESSAGE[400])
    return { status: bpStatus, code: STATUS_CODE[bpStatus] ?? ErrorCode.BAD_REQUEST, message, details: [] }
  }
  // Prisma known request errors (duck-typed so this file does not depend on the generated client).
  if (e?.name === 'PrismaClientKnownRequestError' && typeof e.code === 'string') {
    if (e.code === 'P2002') return { status: 409, code: ErrorCode.CONFLICT, message: 'A record with these details already exists', details: [] }
    if (e.code === 'P2025') return { status: 404, code: ErrorCode.NOT_FOUND, message: SAFE_MESSAGE[404], details: [] }
    if (e.code === 'P2003') return { status: 409, code: ErrorCode.CONFLICT, message: 'Related record is missing or still in use', details: [] }
  }
  return { status: HttpStatus.INTERNAL_SERVER_ERROR, code: ErrorCode.INTERNAL_ERROR, message: SAFE_MESSAGE[500], details: [] }
}

/** Global filter: every error leaves the API in the same shape, with no stack traces or DB internals. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly logger: PinoLogger) {
    logger.setContext('ExceptionFilter')
  }

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp()
    const res = ctx.getResponse<Response>()
    const req = ctx.getRequest<Request & { id?: string }>()
    const r = renderError(exception)
    if (r.status >= 500) this.logger.error({ err: exception, path: req.path }, 'Unhandled error')
    else this.logger.debug({ code: r.code, status: r.status, path: req.path }, 'Request rejected')

    const body: ErrorBody = { success: false, error: { code: r.code, message: r.message, details: r.details, requestId: req.id ? String(req.id) : undefined } }
    if (!res.headersSent) res.status(r.status).json(body)
  }
}
