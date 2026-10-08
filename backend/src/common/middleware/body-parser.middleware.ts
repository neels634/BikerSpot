import { Injectable, NestMiddleware } from '@nestjs/common'
import { json, urlencoded } from 'express'
import type { NextFunction, Request, Response } from 'express'

export const JSON_BODY_LIMIT = '100kb'

const parseJson = json({ limit: JSON_BODY_LIMIT })
const parseForm = urlencoded({ limit: JSON_BODY_LIMIT, extended: false })

/**
 * Body parsing runs as Nest middleware (after request logging) rather than as raw Express middleware,
 * so rejected bodies (malformed / too large) still get a request id, a log line and the standard error envelope.
 */
@Injectable()
export class BodyParserMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    parseJson(req, res, (err?: unknown) => (err ? next(err) : parseForm(req, res, next)))
  }
}
