import { ApprovalOriginsDto } from '../../../../inventory/adapters/in/http/stock-origin.dto.js';
import { Controller, Inject, Body, Param, Query } from '@nestjs/common';
import { API_ENDPOINTS, type Principal } from '@magenis/api-contract';
import { HttpEndpoint, CurrentUser } from '../../../../../infrastructure/http/endpoint.js';
import { QuotationService } from '../../../application/quotation-service.js';
import { CartDto, SubmitQuotation } from '../../../../cart/adapters/in/http/cart.dto.js';
import { ApproveQuotation } from '../../../application/use-cases/approve-quotation.js';
import { QuotationsAdminListQuery } from '../../../../administrators/adapters/in/http/admin-list-query.dto.js';
const routes = API_ENDPOINTS.quotations;
@Controller()
export class QuotationsController {
  constructor(
    @Inject(QuotationService) private readonly service: QuotationService,
    @Inject(ApproveQuotation) private readonly approveQuotation: ApproveQuotation,
  ) {}
  @HttpEndpoint(API_ENDPOINTS.cart.review, 'PUBLIC')
  review(@Body() body: CartDto) {
    return this.service.review(body.items);
  }
  @HttpEndpoint(routes.submit, 'CUSTOMER')
  submit(@CurrentUser() user: Principal, @Body() body: SubmitQuotation) {
    return this.service.submit(user.id, body.items, body.requestId);
  }
  @HttpEndpoint(routes.mine, 'CUSTOMER')
  mine(@CurrentUser() user: Principal) {
    return this.service.history(user.id);
  }
  @HttpEndpoint(routes.page, 'ADMIN')
  page(@Query() query: QuotationsAdminListQuery) {
    return this.service.adminPage(query);
  }
  @HttpEndpoint(routes.list, 'ADMIN')
  list() {
    return this.service.pendingAndHistory();
  }
  @HttpEndpoint(routes.approve, 'ADMIN')
  async approve(@Param('quotationId') id: string, @Body() body?: ApprovalOriginsDto) {
    await this.approveQuotation.execute(id, body?.lines);
    return { ok: true };
  }
  @HttpEndpoint(routes.reject, 'ADMIN')
  async reject(@Param('quotationId') id: string) {
    await this.service.reject(id);
    return { ok: true };
  }
}
