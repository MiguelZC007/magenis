import { API_ENDPOINTS } from '@magenis/api-contract';
import { Body, Controller, Inject, Param, ParseUUIDPipe } from '@nestjs/common';
import { HttpEndpoint } from '../../../../../infrastructure/http/endpoint.js';
import { CatalogEditor } from '../../../application/ports/catalog-editor.js';
import { CategoryEdit, ProductEdit, ProductPublication, SubcategoryEdit } from './edit.dto.js';

const { catalog } = API_ENDPOINTS;
@Controller()
export class CatalogEditorController {
  constructor(@Inject(CatalogEditor) private readonly editor: CatalogEditor) {}
  @HttpEndpoint(catalog.categories.save, 'ADMIN') category(@Body() body: CategoryEdit) {
    return this.editor.category(body);
  }
  @HttpEndpoint(catalog.subcategories.save, 'ADMIN') subcategory(@Body() body: SubcategoryEdit) {
    return this.editor.subcategory(body);
  }
  @HttpEndpoint(catalog.products.publication, 'ADMIN') publication(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Body() body: ProductPublication,
  ) {
    return this.editor.publication(productId, body.active);
  }
  @HttpEndpoint(catalog.products.save, 'ADMIN') product(@Body() body: ProductEdit) {
    return this.editor.product(body);
  }
}
