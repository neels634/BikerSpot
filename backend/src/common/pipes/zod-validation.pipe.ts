import { PipeTransform } from '@nestjs/common'
import type { ZodType } from 'zod'
import { AppError } from '../errors/app-error'
import { zodDetails } from '../filters/all-exceptions.filter'

/**
 * The one validation strategy for the API: every body / query / param is parsed with a Zod schema.
 * Unknown object keys are stripped by Zod, so handlers only ever see validated, typed input.
 *
 *   @Post() create(@Body(new ZodValidationPipe(CreatePostSchema)) dto: CreatePost) {}
 */
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value)
    if (!result.success) throw AppError.validation(zodDetails(result.error))
    return result.data
  }
}
