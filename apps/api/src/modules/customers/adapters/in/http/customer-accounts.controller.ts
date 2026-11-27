import { Body, Controller, Inject, Query } from '@nestjs/common';
import { IsString, Length } from 'class-validator';
import { API_ENDPOINTS, type SaleCustomer } from '@magenis/api-contract';
import { HttpEndpoint } from '../../../../../infrastructure/http/endpoint.js';
import { Registration } from '../../../../auth/adapters/in/http/auth.dto.js';
import { AuthService } from '../../../../auth/application/auth-service.js';
import { CustomerAccounts } from '../../../application/ports/customer-accounts.js';
import { normalizePhone } from '../../../domain/phone.js';

class CustomerLookup {
  @IsString() @Length(1, 32) phone!: string;
}

@Controller()
export class CustomerAccountsController {
  constructor(
    @Inject(CustomerAccounts) private readonly customers: CustomerAccounts,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  @HttpEndpoint(API_ENDPOINTS.customers.lookup, 'ADMIN')
  async lookup(@Query() query: CustomerLookup) {
    return { customer: await this.customers.lookup(query.phone) };
  }

  @HttpEndpoint(API_ENDPOINTS.customers.create, 'ADMIN')
  async create(@Body() body: Registration): Promise<SaleCustomer> {
    const { id, name } = await this.auth.register(body.name, body.phone, body.password);
    return { id, name, phone: normalizePhone(body.phone) };
  }
}
