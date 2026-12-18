import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { SERVICE_AUTH_KEY } from '../decorators/service-auth.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';

describe('JwtAuthGuard', () => {
  const env = process.env;
  let reflector: Reflector;
  let guard: JwtAuthGuard;
  let jwtCheck: jest.SpyInstance;

  const contextWith = (headers: Record<string, string> = {}) =>
    ({
      getHandler: () => function handler() {},
      getClass: () => class Controller {},
      switchToHttp: () => ({ getRequest: () => ({ headers }) }),
    } as unknown as ExecutionContext);

  const markedAs = (marks: Record<string, boolean>) =>
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockImplementation((key: string) => marks[key]);

  beforeEach(() => {
    process.env = { ...env, API_KEY_1: 'service-key' };
    delete process.env.API_KEY_2;
    reflector = new Reflector();
    guard = new JwtAuthGuard(reflector);
    jwtCheck = jest
      .spyOn(Object.getPrototypeOf(JwtAuthGuard.prototype), 'canActivate')
      .mockReturnValue('jwt-checked');
  });

  afterEach(() => jest.restoreAllMocks());
  afterAll(() => {
    process.env = env;
  });

  it('lets @Public() routes through without any credentials', () => {
    markedAs({ [IS_PUBLIC_KEY]: true });
    expect(guard.canActivate(contextWith())).toBe(true);
    expect(jwtCheck).not.toHaveBeenCalled();
  });

  it('accepts the service key on @ServiceAuth() routes', () => {
    markedAs({ [SERVICE_AUTH_KEY]: true });
    expect(guard.canActivate(contextWith({ 'api-key': 'service-key' }))).toBe(true);
    expect(jwtCheck).not.toHaveBeenCalled();
  });

  it('falls back to the JWT on @ServiceAuth() routes when the key is wrong or missing', () => {
    markedAs({ [SERVICE_AUTH_KEY]: true });
    expect(guard.canActivate(contextWith({ 'api-key': 'wrong' }))).toBe('jwt-checked');
    expect(guard.canActivate(contextWith())).toBe('jwt-checked');
  });

  it('ignores the service key on routes without @ServiceAuth()', () => {
    markedAs({});
    expect(guard.canActivate(contextWith({ 'api-key': 'service-key' }))).toBe('jwt-checked');
    expect(jwtCheck).toHaveBeenCalledTimes(1);
  });

  it('rejects a request passport found no user for', () => {
    expect(() => guard.handleRequest(null, false)).toThrow(UnauthorizedException);
    const error = new Error('jwt expired');
    expect(() => guard.handleRequest(error, false)).toThrow(error);
    expect(guard.handleRequest(null, { username: 'pmu' })).toEqual({ username: 'pmu' });
  });
});
