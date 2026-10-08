import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import cookieParser from 'cookie-parser'
import helmet from 'helmet'
import { Logger } from 'nestjs-pino'
import { AppModule } from './app.module'
import type { Env } from './config/env'

export const API_PREFIX = 'api'

/**
 * Creates the fully configured app (security middleware, limits, prefix, docs) without listening.
 * main.ts and the e2e tests both use this, so tests exercise the real production wiring.
 */
export async function createApp(env: Env): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(env), { bufferLogs: true, bodyParser: false })
  app.useLogger(app.get(Logger))

  if (env.TRUST_PROXY) app.set('trust proxy', 1)
  app.disable('x-powered-by')

  // Security headers. The API serves JSON only, so a locked-down CSP is safe; Swagger UI gets a relaxed one.
  const strict = helmet({ crossOriginResourcePolicy: { policy: 'same-site' } })
  const docs = helmet({ contentSecurityPolicy: { directives: { 'script-src': ["'self'", "'unsafe-inline'"], 'img-src': ["'self'", 'data:'] } } })
  app.use((req: { path: string }, res: unknown, next: () => void) => (req.path.startsWith(`/${API_PREFIX}/docs`) ? docs : strict)(req as never, res as never, next))

  // CORS: only the configured frontend origin, with credentials (cookies) allowed.
  app.enableCors({
    origin: (origin, cb) => cb(null, !origin || origin === env.FRONTEND_URL),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-Requested-With', 'X-CSRF-Token', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
  })

  // Body parsing + size limits live in BodyParserMiddleware (runs after request logging).
  app.use(cookieParser())

  app.setGlobalPrefix(API_PREFIX)
  app.enableShutdownHooks()

  if (env.SWAGGER_ENABLED) {
    const config = new DocumentBuilder()
      .setTitle('BikerSpot API')
      .setDescription('REST API for BikerSpot. Errors use `{ success: false, error: { code, message, details } }`.')
      .setVersion('0.1.0')
      .addCookieAuth('bs_session')
      .build()
    SwaggerModule.setup(`${API_PREFIX}/docs`, app, () => SwaggerModule.createDocument(app, config), { jsonDocumentUrl: `${API_PREFIX}/docs-json` })
  }
  return app
}
