import { Controller, Get, UseGuards } from '@nestjs/common';
import { RateLimitGuard } from './rate-limit.guard';

@Controller('cupom')
@UseGuards(RateLimitGuard)
export class CupomController {
  @Get()
  gerar() {
    return { cupom: 'DESCONTO-' + Math.random().toString(36).slice(2, 8).toUpperCase() };
  }
}
