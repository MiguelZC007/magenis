import { Body, Controller, Inject, Param, Query } from '@nestjs/common';
import { API_ENDPOINTS as routes } from '@magenis/api-contract';
import { HttpEndpoint } from '../../../../../infrastructure/http/endpoint.js';
import {
  AdminListQuery,
  CommerceDatesQuery,
} from '../../../../administrators/adapters/in/http/admin-list-query.dto.js';
import { PrismaLots } from '../../out/prisma-lots.js';
import { PrismaExpenses } from '../../out/prisma-expenses.js';
import { PrismaProfit } from '../../out/prisma-profit.js';
import { ExpenseDto, LotCreateDto, LotLinkDto, ReceiptChangeDto } from './purchases.dto.js';

@Controller()
export class PurchasesController {
  constructor(
    @Inject(PrismaLots) private readonly lots: PrismaLots,
    @Inject(PrismaExpenses) private readonly expenses: PrismaExpenses,
    @Inject(PrismaProfit) private readonly profit: PrismaProfit,
  ) {}

  @HttpEndpoint(routes.lots.page, 'ADMIN')
  list(@Query() query: AdminListQuery) {
    return this.lots.page(query);
  }

  @HttpEndpoint(routes.lots.detail, 'ADMIN')
  detail(@Param('lotId') id: string) {
    return this.lots.detail(id);
  }

  @HttpEndpoint(routes.lots.create, 'ADMIN')
  create(@Body() input: LotCreateDto) {
    return this.lots.create(input);
  }

  @HttpEndpoint(routes.lots.link, 'ADMIN')
  async link(@Param('lotId') id: string, @Body() input: LotLinkDto) {
    await this.lots.revise(id, input.productId, input.requestId, input.quantity);
    return { ok: true };
  }

  @HttpEndpoint(routes.lots.unlink, 'ADMIN')
  async unlink(
    @Param('lotId') id: string,
    @Param('productId') productId: string,
    @Body() input: ReceiptChangeDto,
  ) {
    await this.lots.revise(id, productId, input.requestId);
    return { ok: true };
  }

  @HttpEndpoint(routes.reports.profit, 'ADMIN')
  report(@Query() query: CommerceDatesQuery) {
    return this.profit.report(query);
  }

  @HttpEndpoint(routes.reports.expenses, 'ADMIN')
  expenseList(@Query() query: CommerceDatesQuery) {
    return this.expenses.page(query);
  }

  @HttpEndpoint(routes.reports.saveExpense, 'ADMIN')
  saveExpense(@Body() input: ExpenseDto) {
    return this.expenses.save(input);
  }

  @HttpEndpoint(routes.reports.voidExpense, 'ADMIN')
  async voidExpense(@Param('expenseId') id: string) {
    await this.expenses.void(id);
    return { ok: true };
  }
}
