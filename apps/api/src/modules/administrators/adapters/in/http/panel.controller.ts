import { Controller, Inject } from '@nestjs/common';
import { API_ENDPOINTS as routes } from '@magenis/api-contract';
import { HttpEndpoint } from '../../../../../infrastructure/http/endpoint.js';
import { PanelReader } from '../../../application/ports/panel-reader.js';
@Controller()
export class PanelController {
  constructor(@Inject(PanelReader) private readonly panel: PanelReader) {}
  @HttpEndpoint(routes.catalog.products.manage, 'ADMIN') products() {
    return this.panel.products();
  }
  @HttpEndpoint(routes.catalog.categories.manage, 'ADMIN') categories() {
    return this.panel.categories();
  }
  @HttpEndpoint(routes.catalog.subcategories.manage, 'ADMIN') subcategories() {
    return this.panel.subcategories();
  }
  @HttpEndpoint(routes.inventory.list, 'ADMIN') inventory() {
    return this.panel.products();
  }
  @HttpEndpoint(routes.customers.list, 'ADMIN') customers() {
    return this.panel.accounts('CUSTOMER');
  }
  @HttpEndpoint(routes.administrators.list, 'ADMIN') administrators() {
    return this.panel.accounts('ADMIN');
  }
  @HttpEndpoint(routes.sales.list, 'ADMIN') sales() {
    return this.panel.sales();
  }
}
