import { BadRequestException, NotFoundException, PayloadTooLargeException } from '@nestjs/common'
import { z } from 'zod'
import { AppError } from '../errors/app-error'
import { ZodValidationPipe } from '../pipes/zod-validation.pipe'
import { renderError } from './all-exceptions.filter'

describe('renderError', () => {
  it('renders AppError as-is', () => {
    expect(renderError(AppError.conflict('Username taken'))).toEqual({ status: 409, code: 'CONFLICT', message: 'Username taken', details: [] })
  })

  it('maps Zod failures to 422 VALIDATION_ERROR with field paths', () => {
    const r = z.object({ username: z.string().min(3) }).safeParse({ username: 'a' })
    const out = renderError(r.error)
    expect(out.status).toBe(422)
    expect(out.code).toBe('VALIDATION_ERROR')
    expect(out.details[0].path).toBe('username')
  })

  it('maps framework exceptions to safe, generic messages', () => {
    expect(renderError(new NotFoundException('Cannot GET /api/secret-internal-path'))).toMatchObject({ status: 404, code: 'NOT_FOUND', message: 'Not found' })
    expect(renderError(new PayloadTooLargeException())).toMatchObject({ status: 413, code: 'PAYLOAD_TOO_LARGE' })
    expect(renderError(new BadRequestException('Unexpected token } in JSON'))).toMatchObject({ status: 400, message: 'Bad request' })
  })

  it('maps Prisma unique / not-found errors without exposing the query', () => {
    const p2002 = Object.assign(new Error('Unique constraint failed on the fields: (`username`) SELECT ...'), { name: 'PrismaClientKnownRequestError', code: 'P2002' })
    expect(renderError(p2002)).toMatchObject({ status: 409, code: 'CONFLICT' })
    expect(renderError(p2002).message).not.toMatch(/SELECT|username/)
    const p2025 = Object.assign(new Error('x'), { name: 'PrismaClientKnownRequestError', code: 'P2025' })
    expect(renderError(p2025)).toMatchObject({ status: 404 })
  })

  it('hides unknown errors behind a generic 500', () => {
    const out = renderError(new Error('connection string postgres://admin:hunter2@db'))
    expect(out).toEqual({ status: 500, code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.', details: [] })
  })
})

describe('ZodValidationPipe', () => {
  const pipe = new ZodValidationPipe(z.object({ title: z.string().min(1).max(10) }))
  it('returns parsed data and strips unknown keys', () => {
    expect(pipe.transform({ title: 'ok', role: 'ADMIN' })).toEqual({ title: 'ok' })
  })
  it('throws a 422 AppError listing every invalid field', () => {
    try {
      pipe.transform({ title: '' })
      fail('should throw')
    } catch (e) {
      expect(e).toBeInstanceOf(AppError)
      expect((e as AppError).getStatus()).toBe(422)
      expect((e as AppError).details[0].path).toBe('title')
    }
  })
})
