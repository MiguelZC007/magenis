import type { Passwords } from '../../application/auth-service.js';

export const passwords: Passwords = {
  hash: (password) =>
    Bun.password.hash(password, { algorithm: 'argon2id', memoryCost: 65536, timeCost: 3 }),
  verify: (hash, password) => Bun.password.verify(password, hash),
};
