import { createHash, randomBytes } from 'node:crypto';
import { JwtSigner } from '@nestjs/authentication';
import type { Principal } from '@magenis/api-contract';
import type { Database } from '../../../../infrastructure/database/client.js';
import { BusinessError } from '../../../shared/business-error.js';
import { publicIdentity } from './prisma-identity-store.js';

const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const audience = 'magenis-web';
const issuer = 'magenis-api';
export class TokenService {
  private readonly signer: JwtSigner;
  constructor(
    private readonly db: Database,
    secret: string,
  ) {
    if (secret.length < 32) throw new Error('JWT_SECRET must have at least 32 characters');
    this.signer = new JwtSigner({ key: secret, issuer, audience, ttl: '15m' });
  }
  async issue(user: Principal) {
    const refreshToken = randomBytes(48).toString('base64url');
    await this.db.refreshSession.create({
      data: {
        accountId: user.id,
        tokenHash: digest(refreshToken),
        expiresAt: new Date(Date.now() + 14 * 86400000),
      },
    });
    return { refreshToken, accessToken: this.signer.sign({ sub: user.id }), user };
  }
  async rotate(token: string) {
    const tokenHash = digest(token);
    return this.db.$transaction(async (tx) => {
      const previous = await tx.refreshSession.findUnique({
        where: { tokenHash },
        include: { account: { select: { ...publicIdentity, enabled: true } } },
      });
      if (!previous || previous.expiresAt <= new Date() || !previous.account.enabled)
        throw new BusinessError('UNAUTHORIZED', 401);
      if (!(await tx.refreshSession.deleteMany({ where: { tokenHash } })).count)
        throw new BusinessError('UNAUTHORIZED', 401);
      const { id, name, role } = previous.account;
      const refreshToken = randomBytes(48).toString('base64url');
      await tx.refreshSession.create({
        data: { accountId: id, tokenHash: digest(refreshToken), expiresAt: previous.expiresAt },
      });
      return { user: { id, name, role }, accessToken: this.signer.sign({ sub: id }), refreshToken };
    });
  }
  revoke(token: string) {
    return this.db.refreshSession.deleteMany({ where: { tokenHash: digest(token) } });
  }
}
