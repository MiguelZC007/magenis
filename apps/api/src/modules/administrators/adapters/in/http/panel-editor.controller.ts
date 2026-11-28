import { Controller, Inject, Body, Param } from '@nestjs/common';
import { API_ENDPOINTS as routes } from '@magenis/api-contract';
import { HttpEndpoint } from '../../../../../infrastructure/http/endpoint.js';
import { AdminEdit, NameEdit, Adjustment } from '../../../../catalog/adapters/in/http/edit.dto.js';
import { CustomerAccounts } from '../../../../customers/application/ports/customer-accounts.js';
import { SaleCancellations } from '../../../../sales/application/ports/sale-cancellations.js';
import { StockAdjustments } from '../../../../inventory/application/ports/stock-adjustments.js';
import { AdminAccounts } from '../../../application/ports/admin-accounts.js';
@Controller()
export class PanelEditorController {
  constructor(
    @Inject(AdminAccounts) private readonly admins: AdminAccounts,
    @Inject(CustomerAccounts) private readonly customers: CustomerAccounts,
    @Inject(StockAdjustments) private readonly stock: StockAdjustments,
    @Inject(SaleCancellations) private readonly sales: SaleCancellations,
  ) {}
  @HttpEndpoint(routes.administrators.save, 'ADMIN') async admin(@Body() data: AdminEdit) {
    await this.admins.save(data);
    return { ok: true };
  }
  @HttpEndpoint(routes.customers.rename, 'ADMIN') async rename(
    @Param('customerId') id: string,
    @Body() data: NameEdit,
  ) {
    await this.customers.rename(id, data.name);
    return { ok: true };
  }
  @HttpEndpoint(routes.inventory.sources, 'ADMIN') sources(@Param('productId') id: string) {
    return this.stock.sources(id);
  }
  @HttpEndpoint(routes.inventory.adjust, 'ADMIN') async adjust(
    @Param('productId') id: string,
    @Body() data: Adjustment,
  ) {
    await this.stock.adjust(id, data);
    return { ok: true };
  }
  @HttpEndpoint(routes.sales.cancel, 'ADMIN') async cancel(@Param('saleId') id: string) {
    await this.sales.cancel(id);
    return { ok: true };
  }
}
