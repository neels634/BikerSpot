import { DynamicModule, Global, Module } from '@nestjs/common'
import { APP_ENV, Env, loadEnv } from './env'

/** Provides the validated environment as the `APP_ENV` token everywhere in the app. */
@Global()
@Module({})
export class AppConfigModule {
  static forRoot(env: Env = loadEnv()): DynamicModule {
    return { module: AppConfigModule, providers: [{ provide: APP_ENV, useValue: env }], exports: [APP_ENV] }
  }
}
