import { Controller, Get, HttpStatus } from '@nestjs/common'
import { ApiOperation, ApiTags } from '@nestjs/swagger'
import { Public } from '../auth/decorators'
import { AppError, ErrorCode } from '../common/errors/app-error'
import { PrismaService } from '../prisma/prisma.service'

@ApiTags('Health')
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Liveness: the API process is up' })
  live() {
    return { status: 'ok', uptimeSeconds: Math.round(process.uptime()) }
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness: the API can reach PostgreSQL' })
  async ready() {
    if (!(await this.prisma.ping())) {
      throw new AppError(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.SERVICE_UNAVAILABLE, 'Database unavailable')
    }
    return { status: 'ok', database: 'up' }
  }
}
