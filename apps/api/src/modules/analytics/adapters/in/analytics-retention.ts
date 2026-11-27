import { Inject, Injectable, Logger } from '@nestjs/common';
import { AnalyticsService } from '../../application/analytics-service.js';

@Injectable()
export class AnalyticsRetention {
  private readonly logger = new Logger(AnalyticsRetention.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(@Inject(AnalyticsService) private readonly analytics: AnalyticsService) {}

  onApplicationBootstrap() {
    const purge = () => {
      void this.analytics
        .purge()
        .catch(() => this.logger.error('Unable to purge expired analytics'));
    };
    this.timer = setInterval(purge, 60 * 60 * 1000).unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }
}
