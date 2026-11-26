import { Body, Controller, Inject, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { API_ENDPOINTS, API_PREFIX, type Principal } from '@magenis/api-contract';
import { HttpEndpoint, CurrentUser } from '../../../../../infrastructure/http/endpoint.js';
import { AuthService } from '../../../application/auth-service.js';
import { TokenService } from '../../out/token-service.js';
import { AdminCredentials, CustomerCredentials, Registration } from './auth.dto.js';
const routes = API_ENDPOINTS.auth;
const COOKIE = 'magenis_refresh';
const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  path: API_PREFIX + '/auth',
  secure: process.env.NODE_ENV === 'production',
};
@Controller()
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(TokenService) private readonly tokens: TokenService,
  ) {}
  private respond(
    reply: FastifyReply,
    { refreshToken, ...result }: Awaited<ReturnType<TokenService['issue']>>,
  ) {
    reply.setCookie(COOKIE, refreshToken, { ...cookieOptions, maxAge: 14 * 86400 });
    return result;
  }
  @HttpEndpoint(routes.register, 'PUBLIC')
  async register(@Body() body: Registration, @Res({ passthrough: true }) reply: FastifyReply) {
    const user = await this.auth.register(body.name, body.phone, body.password);
    return this.respond(reply, await this.tokens.issue(user));
  }
  @HttpEndpoint(routes.signIn, 'PUBLIC')
  async signIn(@Body() body: CustomerCredentials, @Res({ passthrough: true }) reply: FastifyReply) {
    return this.respond(
      reply,
      await this.tokens.issue(await this.auth.signIn(body.phone, body.password, 'CUSTOMER')),
    );
  }
  @HttpEndpoint(routes.adminSignIn, 'PUBLIC')
  async adminSignIn(
    @Body() body: AdminCredentials,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return this.respond(
      reply,
      await this.tokens.issue(await this.auth.signIn(body.email, body.password, 'ADMIN')),
    );
  }
  @HttpEndpoint(routes.me, 'SIGNED_IN')
  me(@CurrentUser() user: Principal) {
    return user;
  }
  @HttpEndpoint(routes.refresh, 'PUBLIC')
  async refresh(@Req() req: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    return this.respond(reply, await this.tokens.rotate(req.cookies[COOKIE] ?? ''));
  }
  @HttpEndpoint(routes.signOut, 'PUBLIC')
  async signOut(@Req() req: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    await this.tokens.revoke(req.cookies[COOKIE] ?? '');
    reply.clearCookie(COOKIE, cookieOptions);
    return { ok: true };
  }
}
