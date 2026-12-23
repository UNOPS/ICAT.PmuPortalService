import { UserTypeNames } from 'src/user-type/user-types-names';
import { AuthService } from './auth.service';

describe('AuthService.login', () => {
  const user = {
    username: 'user@example.org',
    status: 0,
    userType: { id: UserTypeNames.PMUUser, name: 'PMU User' },
    institution: { id: 7 },
    country: { id: 1 },
  };

  function setup(overrides = {}) {
    const users = {
      validateUser: jest.fn(async (_name: string, password: string) => password === 'right'),
      findByUserName: jest.fn(async () => ({ ...user, ...overrides })),
    };
    const jwt = { sign: jest.fn(() => 'token') };
    return { service: new AuthService(users as any, jwt as any, null), users, jwt };
  }

  it('issues a token for an active user', async () => {
    const { service, jwt } = setup();
    const result = await service.login({ username: user.username, password: 'right' });
    expect(result).toEqual({ access_token: 'token' });
    expect(jwt.sign).toHaveBeenCalledWith(
      expect.objectContaining({ usr: user.username, institutionId: 7, roles: ['PMU User'] }),
      expect.anything(),
    );
  });

  it('refuses a wrong password and a deactivated or deleted user', async () => {
    const wrong = await setup().service.login({ username: user.username, password: 'wrong' });
    expect(wrong).toBeNull();
    for (const status of [1, -10, -20]) {
      const { service } = setup({ status });
      expect(await service.login({ username: user.username, password: 'right' })).toBeNull();
    }
  });

  it('never looks a user up without a user name or password', async () => {
    const { service, users } = setup();
    expect(await service.login({ username: undefined, password: 'right' })).toBeNull();
    expect(await service.login({ username: user.username, password: undefined })).toBeNull();
    expect(users.validateUser).not.toHaveBeenCalled();
  });
});
