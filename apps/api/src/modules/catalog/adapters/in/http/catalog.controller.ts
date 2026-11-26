import { Controller, Inject, Query, Param } from '@nestjs/common';
import { API_ENDPOINTS, parseCatalogSort } from '@magenis/api-contract';
import { HttpEndpoint } from '../../../../../infrastructure/http/endpoint.js';
import { CatalogReader } from '../../../application/ports/catalog-reader.js';
@Controller()
export class CatalogController {
  constructor(@Inject(CatalogReader) private readonly catalog: CatalogReader) {}
  @HttpEndpoint(API_ENDPOINTS.catalog.products.list, 'PUBLIC')
  list(@Query('q') q?: string, @Query('category') category?: string, @Query('sort') sort?: string) {
    return this.catalog.list(q, category, parseCatalogSort(sort));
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
