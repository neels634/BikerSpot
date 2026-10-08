import { DynamicModule, MiddlewareConsumer, Module, NestModule } from '@nestjs/common'
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'
import { LoggerModule } from 'nestjs-pino'
import { AuditModule } from './audit/audit.module'
import { AuthModule } from './auth/auth.module'
import { AUTH_RATE_LIMIT } from './auth/decorators'
import { CsrfGuard } from './auth/guards/csrf.guard'
import { SessionAuthGuard } from './auth/guards/session-auth.guard'
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter'
import { EnvelopeInterceptor } from './common/interceptors/envelope.interceptor'
import { loggerParams } from './common/logging/logger.config'
import { BodyParserMiddleware } from './common/middleware/body-parser.middleware'
import { AppConfigModule } from './config/config.module'
import type { Env } from './config/env'
import { HealthModule } from './health/health.module'
import { PrismaModule } from './prisma/prisma.module'

@Module({})
export class AppModule implements NestModule {
  /** Built from a validated env so tests can boot the exact same module graph with their own config. */
  static forRoot(env: Env): DynamicModule {
    return {
      module: AppModule,
      imports: [
        AppConfigModule.forRoot(env),
        LoggerModule.forRoot(loggerParams(env)),
        // Per-IP rate limits. In-memory store; switch to a Redis store when running more than one instance.
        ThrottlerModule.forRoot({
          throttlers: [
            { name: 'default', ttl: 60_000, limit: env.RATE_LIMIT_PER_MIN },
            {
              name: 'auth',
              ttl: 60_000,
              limit: env.AUTH_RATE_LIMIT_PER_MIN,
              skipIf: (ctx) => !Reflect.getMetadata(AUTH_RATE_LIMIT, ctx.getHandler()),
            },
          ],
        }),
        PrismaModule,
        AuditModule,
        HealthModule,
        AuthModule,
      ],
      providers: [
        // Guard order matters: rate limit first, then CSRF, then authentication.
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_GUARD, useClass: CsrfGuard },
        { provide: APP_GUARD, useClass: SessionAuthGuard },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
        { provide: APP_INTERCEPTOR, useClass: EnvelopeInterceptor },
      ],
    }
  }

  configure(consumer: MiddlewareConsumer) {
    consumer.apply(BodyParserMiddleware).forRoutes('*path')
  }
}
