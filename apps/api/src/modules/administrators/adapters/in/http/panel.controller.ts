import { API_ENDPOINTS as routes } from '@magenis/api-contract';
import { Controller, Inject, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { HttpEndpoint } from '../../../../../infrastructure/http/endpoint.js';
import { PanelReader } from '../../../application/ports/panel-reader.js';
import { CatalogAdminListQuery, SalesAdminListQuery } from './admin-list-query.dto.js';
@Controller()
export class PanelController {
  constructor(@Inject(PanelReader) private readonly panel: PanelReader) {}
  @HttpEndpoint(routes.catalog.products.page, 'ADMIN') productPage(
    @Query() query: CatalogAdminListQuery,
  ) {
    return this.panel.productPage(query);
  }
  @HttpEndpoint(routes.catalog.products.detail, 'ADMIN') product(
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.panel.product(productId);
  }
  @HttpEndpoint(routes.inventory.page, 'ADMIN') inventoryPage(
    @Query() query: CatalogAdminListQuery,
  ) {
    return this.panel.productPage(query);
  }
  @HttpEndpoint(routes.catalog.subcategories.page, 'ADMIN') subcategoryPage(
    @Query() query: CatalogAdminListQuery,
  ) {
    return this.panel.subcategoryPage(query);
  }
  @HttpEndpoint(routes.customers.page, 'ADMIN') customerPage(
    @Query() query: CatalogAdminListQuery,
  ) {
    return this.panel.accountPage('CUSTOMER', query);
  }
  @HttpEndpoint(routes.administrators.page, 'ADMIN') administratorPage(
    @Query() query: CatalogAdminListQuery,
  ) {
    return this.panel.accountPage('ADMIN', query);
  }
  @HttpEndpoint(routes.catalog.products.manage, 'ADMIN') products() {
    return this.panel.products();
  }
  @HttpEndpoint(routes.catalog.categories.page, 'ADMIN') categoryPage(
    @Query() query: CatalogAdminListQuery,
  ) {
    return this.panel.categoryPage(query);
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
  @HttpEndpoint(routes.catalog.options, 'ADMIN') options() {
    return this.panel.options();
  }
  @HttpEndpoint(routes.sales.page, 'ADMIN') salePage(@Query() query: SalesAdminListQuery) {
    return this.panel.salePage(query);
  }
  @HttpEndpoint(routes.sales.list, 'ADMIN') sales() {
    return this.panel.sales();
  }
}
