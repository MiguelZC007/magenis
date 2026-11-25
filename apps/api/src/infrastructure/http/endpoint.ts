import {
  applyDecorators,
  Get,
  Post,
  SetMetadata,
  createParamDecorator,
  type ExecutionContext,
} from '@nestjs/common';
import type { Endpoint, Principal } from '@magenis/api-contract';
import type { FastifyRequest } from 'fastify';

export type Access = 'PUBLIC' | 'CUSTOMER' | 'ADMIN' | 'SIGNED_IN';
export interface RequestWithUser extends FastifyRequest {
  user: Principal;
}
export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<RequestWithUser>().user,
);
export function HttpEndpoint(endpoint: Endpoint, access: Access) {
  const route = endpoint.method === 'GET' ? Get : Post;
  return applyDecorators(route(endpoint.path), SetMetadata('access', access));
}
