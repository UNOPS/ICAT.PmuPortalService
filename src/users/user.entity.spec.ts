import { classToPlain, plainToClass } from 'class-transformer';

import { User, USER_CREDENTIAL_FIELDS } from './user.entity';

describe('User serialization', () => {
  const stored = {
    id: 1,
    firstName: 'Ana',
    password: '$2b$10$storedhash',
    salt: '$2b$10$storedsalt',
    resetToken: 'reset-token',
    resetTokenExpiration: new Date('2026-12-18T00:00:00Z'),
  };

  it('keeps the stored credentials when crud rebuilds the entity for an update', () => {
    const user = plainToClass(User, { ...stored });
    expect(user.password).toBe(stored.password);
    expect(user.salt).toBe(stored.salt);
    expect(user.resetToken).toBe(stored.resetToken);
  });

  it('leaves the credentials out of every response', () => {
    const body = classToPlain(plainToClass(User, { ...stored }));
    for (const field of USER_CREDENTIAL_FIELDS) {
      expect(body).not.toHaveProperty(field);
    }
    expect(body).toMatchObject({ id: 1, firstName: 'Ana' });
  });
});
