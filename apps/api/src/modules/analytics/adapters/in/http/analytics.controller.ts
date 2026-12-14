import { randomUUID } from 'node:crypto';
import { API_ENDPOINTS, API_PREFIX } from '@magenis/api-contract';
import { Body, Controller, Header, HttpCode, Inject, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { HttpEndpoint } from '../../../../../infrastructure/http/endpoint.js';
import { AnalyticsService } from '../../../application/analytics-service.js';
import type { PageView } from '../../../application/ports/analytics-store.js';
import { visitorLocation } from '../../out/visitor-location.js';
import {
  ActivityBody,
  AnalyticsQuery,
  AnalyticsRankingQuery,
  DeviceBody,
  PageViewBody,
  ReviewBody,
} from './analytics.dto.js';

const routes = API_ENDPOINTS.analytics;
const cookieName = 'magenis_visitor';
const excludedCookie = 'magenis_testing';
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Controller()
export class AnalyticsController {
  constructor(@Inject(AnalyticsService) private readonly analytics: AnalyticsService) {}

  private async record(req: FastifyRequest, reply: FastifyReply, tabId: string, view?: PageView) {
    const cookie = req.cookies[cookieName];
    const existingVisitor = cookie && uuidV4.test(cookie) ? cookie : undefined;
    // Presence updates belong to a browser that has already recorded a page view.
    if (!existingVisitor && !view) return { ok: true };
    const visitorId = existingVisitor ?? randomUUID();
    const internal =
      req.cookies.magenis_admin_activity === '1' || req.cookies[excludedCookie] === '1';
    const forwarded = req.headers['x-forwarded-for'];
    const peer =
      process.env.ANALYTICS_TRUST_PROXY === '1' && typeof forwarded === 'string'
        ? forwarded.split(',').at(-1)!.trim()
        : req.ip;
    const location = await visitorLocation(peer);
    await this.analytics.record(
      visitorId,
      tabId,
      req.headers['user-agent'] ?? '',
      view,
      internal,
      location,
    );
    reply.setCookie(cookieName, visitorId, {
      path: API_PREFIX + '/analytics',
      maxAge: 30 * 86400,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
    });
    return { ok: true };
  }

  @HttpEndpoint(routes.activity, 'PUBLIC')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  activity(
    @Body() body: ActivityBody,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return this.record(req, reply, body.tabId);
  }

  @HttpEndpoint(routes.view, 'PUBLIC')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  view(
    @Body() body: PageViewBody,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return this.record(req, reply, body.tabId, {
      id: body.id,
      page: body.page,
      productId: body.page === 'product' ? body.productId : undefined,
      reload: body.reload,
      source: body.source,
    });
  }

  @HttpEndpoint(routes.summary, 'ADMIN')
  @Header('Cache-Control', 'private, no-store')
  async summary(@Query() query: AnalyticsQuery, @Req() req: FastifyRequest) {
    const result = query.tab
      ? await this.analytics.panel(query.period, query.tab, query)
      : await this.analytics.summary(query.period, query.includeProducts !== 'no', query);
    return { ...result, excludedDevice: req.cookies[excludedCookie] === '1' };
  }

  @HttpEndpoint(routes.device, 'ADMIN')
  @HttpCode(200)
  device(@Body() body: DeviceBody, @Res({ passthrough: true }) reply: FastifyReply) {
    const options = {
      path: API_PREFIX,
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: process.env.NODE_ENV === 'production',
    };
    if (body.excluded) reply.setCookie(excludedCookie, '1', { ...options, maxAge: 365 * 86400 });
    else reply.clearCookie(excludedCookie, options);
    return { excludedDevice: body.excluded };
  }

  @HttpEndpoint(routes.review, 'ADMIN')
  @HttpCode(200)
  review(@Body() body: ReviewBody) {
    return this.analytics.review(body.day, body.decision);
  }

  @HttpEndpoint(routes.ranking, 'ADMIN')
  @Header('Cache-Control', 'private, no-store')
  ranking(@Query() query: AnalyticsRankingQuery) {
    return this.analytics.ranking(query.period, query);
  }
}
