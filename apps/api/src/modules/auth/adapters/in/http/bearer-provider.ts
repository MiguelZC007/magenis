import { JwtBearerProvider, type JwtClaims } from '@nestjs/authentication';
import type { Principal } from '@magenis/api-contract';
import type { Database } from '../../../../../infrastructure/database/client.js';
import { publicIdentity } from '../../out/prisma-identity-store.js';
export class BearerProvider extends JwtBearerProvider<Principal> {
  constructor(
    private readonly db: Database,
    secret: string,
  ) {
    super({ key: secret, issuer: 'magenis-api', audience: 'magenis-web', algorithms: ['HS256'] });
  }
  protected async validate(claims: JwtClaims) {
    if (typeof claims.sub !== 'string') return null;
    return this.db.account.findFirst({
      where: { id: claims.sub, enabled: true },
      select: publicIdentity,
    });
  }
}
