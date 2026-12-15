import { API_ENDPOINTS, parseCatalogSort } from '@magenis/api-contract';
import { Controller, Inject, Param, Query } from '@nestjs/common';
import { HttpEndpoint } from '../../../../../infrastructure/http/endpoint.js';
import { CatalogReader } from '../../../application/ports/catalog-reader.js';
import { CatalogQuery } from './catalog-query.dto.js';
@Controller()
export class CatalogController {
  constructor(@Inject(CatalogReader) private readonly catalog: CatalogReader) {}
  @HttpEndpoint(API_ENDPOINTS.catalog.products.list, 'PUBLIC')
  list(@Query() query: CatalogQuery) {
    return this.catalog.list(
      query.q,
      query.category,
      parseCatalogSort(query.sort),
      query.page,
      query.pageSize,
      query.offers === '1',
    );
  }
  @HttpEndpoint(API_ENDPOINTS.catalog.products.index, 'PUBLIC')
  productIndex() {
    return this.catalog.productIndex();
  }
  @HttpEndpoint(API_ENDPOINTS.catalog.products.bySlug, 'PUBLIC')
  detail(@Param('slug') slug: string) {
    return this.catalog.detail(slug);
  }
  @HttpEndpoint(API_ENDPOINTS.catalog.categories.list, 'PUBLIC')
  categories() {
    return this.catalog.categories();
  }
  @HttpEndpoint(API_ENDPOINTS.catalog.categories.previews, 'PUBLIC')
  categoryPreviews() {
    return this.catalog.categoryPreviews();
  }
}
