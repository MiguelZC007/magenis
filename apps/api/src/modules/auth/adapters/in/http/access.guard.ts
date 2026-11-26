import {
  Injectable,
  Inject,
  ForbiddenException,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { BearerProvider } from './bearer-provider.js';
import { AuthenticationError } from '@nestjs/authentication';
import type { Access, RequestWithUser } from '../../../../../infrastructure/http/endpoint.js';
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(BearerProvider) private readonly bearer: BearerProvider,
  ) {}
  async canActivate(context: ExecutionContext) {
    const access = this.reflector.get<Access>('access', context.getHandler());
    if (access === 'PUBLIC') return true;
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const authentication = await this.bearer.authenticate(context).catch((error) => {
      if (error instanceof AuthenticationError) throw new UnauthorizedException();
      throw error;
    });
    if (!authentication) throw new UnauthorizedException();
    const user = authentication.user;
    if (!access || (access !== 'SIGNED_IN' && access !== user.role)) throw new ForbiddenException();
    request.user = user;
    return true;
  }
}
