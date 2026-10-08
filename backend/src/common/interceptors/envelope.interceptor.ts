import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common'
import type { Response } from 'express'
import { map, type Observable } from 'rxjs'

/** Wraps successful JSON responses as `{ success: true, data }`, matching the error envelope. 204s stay empty. */
@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const res = context.switchToHttp().getResponse<Response>()
    return next.handle().pipe(map((data: unknown) => (res.statusCode === 204 ? undefined : { success: true, data: data ?? null })))
  }
}
