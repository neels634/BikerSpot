import { Module } from '@nestjs/common'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { LoginThrottleService } from './login-throttle.service'
import { PasswordService } from './password.service'
import { SessionsService } from './sessions.service'

@Module({
  controllers: [AuthController],
  providers: [AuthService, SessionsService, PasswordService, LoginThrottleService],
  exports: [SessionsService, PasswordService],
})
export class AuthModule {}
