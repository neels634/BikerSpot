import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, Req, Res } from '@nestjs/common'
import { ApiBody, ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import type { Request, Response } from 'express'
import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe'
import { APP_ENV, type Env } from '../config/env'
import { AuthService } from './auth.service'
import { clearSessionCookie, CSRF_COOKIE, readCookie, SESSION_COOKIE, setCsrfCookie, setSessionCookie } from './cookies'
import { AuthRateLimit, CurrentAuth, Public, type AuthContext } from './decorators'
import { LoginSchema, RegisterSchema, type LoginInput, type RegisterInput } from './dto/auth.schemas'
import { toPublicUser } from './user.view'

const doc = (schema: z.ZodType) => ({ schema: z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Record<string, unknown> })

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(APP_ENV) private readonly env: Env,
  ) {}

  private newCsrf(res: Response) {
    const token = randomBytes(24).toString('base64url')
    setCsrfCookie(res, this.env, token)
    return token
  }

  @Public()
  @Get('csrf')
  @ApiOperation({ summary: 'Get a CSRF token (sets bs_csrf cookie). Send it as X-CSRF-Token on POST/PUT/PATCH/DELETE.' })
  csrf(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return { csrfToken: readCookie(req, CSRF_COOKIE) ?? this.newCsrf(res) }
  }

  @Public()
  @AuthRateLimit()
  @Post('register')
  @ApiOperation({ summary: 'Create an account (username + password) and start a session' })
  @ApiBody(doc(RegisterSchema))
  @ApiResponse({ status: 201, description: 'Registered; session cookie set' })
  @ApiResponse({ status: 409, description: 'USERNAME_TAKEN' })
  @ApiResponse({ status: 422, description: 'VALIDATION_ERROR (username format, password strength)' })
  async register(@Body(new ZodValidationPipe(RegisterSchema)) body: RegisterInput, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const s = await this.auth.register(body, req)
    setSessionCookie(res, this.env, s.token, s.expiresAt)
    return { user: s.user, csrfToken: this.newCsrf(res), sessionExpiresAt: s.expiresAt.toISOString() }
  }

  @Public()
  @AuthRateLimit()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in with username + password' })
  @ApiBody(doc(LoginSchema))
  @ApiResponse({ status: 401, description: 'INVALID_CREDENTIALS' })
  @ApiResponse({ status: 429, description: 'ACCOUNT_LOCKED or TOO_MANY_REQUESTS' })
  async login(@Body(new ZodValidationPipe(LoginSchema)) body: LoginInput, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const s = await this.auth.login(body, req, readCookie(req, SESSION_COOKIE))
    setSessionCookie(res, this.env, s.token, s.expiresAt)
    return { user: s.user, csrfToken: this.newCsrf(res), sessionExpiresAt: s.expiresAt.toISOString() }
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'End the current session (idempotent)' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(readCookie(req, SESSION_COOKIE), req)
    clearSessionCookie(res, this.env)
    // The CSRF token is not bound to the session, so it stays valid (a 204 can't hand the client a new one).
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth('bs_session')
  @ApiOperation({ summary: 'End every session for this account (all devices)' })
  async logoutAll(@CurrentAuth() a: AuthContext, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logoutAll(a.user.id, req)
    clearSessionCookie(res, this.env)
  }

  @Get('me')
  @ApiCookieAuth('bs_session')
  @ApiOperation({ summary: 'The signed-in user' })
  @ApiResponse({ status: 401, description: 'UNAUTHORIZED or SESSION_EXPIRED' })
  me(@CurrentAuth() a: AuthContext) {
    return { user: toPublicUser(a.user), sessionExpiresAt: a.expiresAt.toISOString() }
  }

  @AuthRateLimit()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('bs_session')
  @ApiOperation({ summary: 'Rotate the session token and extend the idle timeout (never past the absolute expiry)' })
  async refresh(@CurrentAuth() a: AuthContext, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const s = await this.auth.refresh(a.sessionId, a.user.id, req)
    setSessionCookie(res, this.env, s.token, s.expiresAt)
    return { user: toPublicUser(a.user), sessionExpiresAt: s.expiresAt.toISOString() }
  }
}
