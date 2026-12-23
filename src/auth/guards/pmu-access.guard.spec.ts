import { ForbiddenException, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { UserTypeNames } from 'src/user-type/user-types-names';
import {
  PMU_PORTAL_ROLES,
  PmuAccess,
} from '../decorators/pmu-access.decorator';
import { Public } from '../decorators/public.decorator';
import { PmuAccessGuard } from './pmu-access.guard';

const { ICATAdmin, ICATUser, PMUAdmin, PMUUser, CountryAdmin } = UserTypeNames;
const OWN = 1;
const OTHER = 2;

const countries = [
  { id: 10, institution: { id: OWN } },
  { id: 20, institution: { id: OTHER } },
  { id: 30, institution: null },
];
const methodologies = [
  { id: 100, country: { id: 10 } },
  { id: 200, country: { id: 20 } },
  { id: 300, country: null },
];

function user(
  id: number,
  username: string,
  type: number,
  institution?: number,
  country?: number,
) {
  return {
    id,
    username,
    status: 0,
    userType: { id: type },
    institution: institution ? { id: institution } : null,
    country: country ? { id: country } : null,
  };
}

const users = [
  user(1, 'icat-admin', ICATAdmin),
  user(2, 'icat-user', ICATUser),
  user(3, 'pmu-admin', PMUAdmin, OWN),
  user(4, 'pmu-user', PMUUser, OWN),
  user(5, 'country-admin', CountryAdmin, undefined, 10),
  user(6, 'other-pmu-user', PMUUser, OTHER),
  user(7, 'other-country-admin', CountryAdmin, undefined, 20),
  { ...user(8, 'inactive-admin', ICATAdmin), status: 1 },
  user(9, 'no-institution', PMUAdmin),
];

function repository(rows: any[]) {
  return {
    findOne: jest.fn(async ({ where }) => {
      const [key, value] = Object.entries(where)[0];
      // Like TypeORM: an empty condition matches the first row.
      return (
        rows.find(
          (row) => value === undefined || value === null || row[key] === value,
        ) ?? null
      );
    }),
  } as any;
}

const guard = new PmuAccessGuard(
  new Reflector(),
  repository(users),
  repository(countries),
  repository(methodologies),
);

type Request = {
  method?: string;
  params?: any;
  query?: any;
  body?: any;
  headers?: any;
};

async function allows(
  username: string | null,
  rule: MethodDecorator | null,
  request: Request,
) {
  class Controller {
    handler() {}
  }
  if (rule) {
    rule(Controller.prototype, 'handler', {
      value: Controller.prototype.handler,
    } as PropertyDescriptor);
  }
  const context: any = {
    getHandler: () => Controller.prototype.handler,
    getClass: () => Controller,
    switchToHttp: () => ({
      getRequest: () => ({
        method: 'POST',
        headers: {},
        params: {},
        query: {},
        ...(username ? { user: { username } } : {}),
        ...request,
      }),
    }),
  };
  try {
    return await guard.canActivate(context);
  } catch (error) {
    expect(error).toBeInstanceOf(ForbiddenException);
    return false;
  }
}

describe('PmuAccessGuard', () => {
  describe('routes without a rule', () => {
    it.each([
      ['icat-admin', true, true],
      ['icat-user', true, false],
      ['pmu-admin', true, false],
      ['pmu-user', true, false],
      ['country-admin', false, false],
      ['inactive-admin', false, false],
      ['deleted-user', false, false],
    ])('%s: read %s, write %s', async (name, canRead, canWrite) => {
      expect(await allows(name, null, { method: 'GET' })).toBe(canRead);
      expect(await allows(name, null, { method: 'PATCH' })).toBe(canWrite);
    });

    it('lets public routes through, and requests without a user only with a service key', async () => {
      process.env.API_KEY_1 = process.env.PMU_SYNC_API_KEY = 'service-key';
      expect(await allows(null, Public(), {})).toBe(true);
      expect(await allows(null, null, { method: 'GET' })).toBe(false);
      expect(
        await allows(null, null, { headers: { 'api-key': 'service-key' } }),
      ).toBe(true);
    });

    it('ignores unrelated metadata', async () => {
      expect(
        await allows('pmu-user', SetMetadata('other', true), {
          method: 'DELETE',
        }),
      ).toBe(false);
    });
  });

  describe('users', () => {
    const rule = PmuAccess(PMU_PORTAL_ROLES, 'user');
    const body = (type: number, institution?: number, country?: number) => ({
      userType: { id: type },
      institution: institution ? { id: institution } : undefined,
      country: country ? { id: country } : undefined,
    });

    it.each([
      ['icat-admin', body(ICATAdmin), true],
      ['icat-user', body(ICATAdmin), false],
      ['icat-user', body(ICATUser), true],
      ['pmu-admin', body(PMUAdmin, OWN), false],
      ['pmu-admin', body(PMUUser, OWN), true],
      ['pmu-admin', body(PMUUser, OTHER), false],
      ['pmu-admin', body(PMUUser), false],
      ['pmu-user', body(PMUUser, OWN), false],
      ['pmu-user', body(CountryAdmin, undefined, 10), true],
      ['pmu-user', body(CountryAdmin, undefined, 20), false],
      ['pmu-user', body(CountryAdmin, undefined, 30), false],
      ['pmu-user', body(CountryAdmin), false],
      ['no-institution', body(CountryAdmin, undefined, 30), false],
      ['pmu-admin', {}, false],
    ])('%s creating %j: %s', async (name, dto, expected) => {
      expect(await allows(name as string, rule, { body: dto })).toBe(expected);
    });

    it('stops role escalation and moving a user in or out of the institution', async () => {
      const update = (name: string, id: number, dto: any) =>
        allows(name, rule, {
          method: 'PATCH',
          params: { id: String(id) },
          body: dto,
        });

      expect(await update('pmu-admin', 4, { firstName: 'New' })).toBe(true);
      expect(
        await update('pmu-admin', 4, { userType: { id: ICATAdmin } }),
      ).toBe(false);
      expect(await update('pmu-admin', 4, { userType: ICATAdmin })).toBe(false);
      expect(await update('pmu-admin', 4, { userType: null })).toBe(false);
      expect(await update('pmu-admin', 4, { institution: { id: OTHER } })).toBe(
        false,
      );
      expect(await update('pmu-admin', 4, { institution: {} })).toBe(false);
      expect(
        await update('pmu-admin', 3, { userType: { id: ICATAdmin } }),
      ).toBe(false);
      expect(await update('pmu-admin', 6, { institution: { id: OWN } })).toBe(
        false,
      );
      expect(await update('pmu-user', 5, { country: { id: 20 } })).toBe(false);
      expect(await update('pmu-user', 7, { country: { id: 10 } })).toBe(false);
      expect(await update('icat-user', 1, { firstName: 'New' })).toBe(false);
    });

    it('checks the id in the body and rejects mixed, malformed or array input', async () => {
      const own = body(CountryAdmin, undefined, 10);
      expect(await allows('pmu-user', rule, { body: { ...own, id: 1 } })).toBe(
        false,
      );
      expect(
        await allows('pmu-user', rule, {
          params: { id: '5' },
          body: { id: 7, ...own },
        }),
      ).toBe(false);
      expect(await allows('pmu-user', rule, { params: { id: '5 or 1' } })).toBe(
        false,
      );
      expect(
        await allows('icat-admin', rule, { body: [body(PMUUser, OWN)] }),
      ).toBe(false);
    });

    it('takes the id from the named query parameter', async () => {
      const status = PmuAccess(PMU_PORTAL_ROLES, 'user', 'id');
      expect(await allows('pmu-user', status, { query: { id: '5' } })).toBe(
        true,
      );
      expect(await allows('pmu-user', status, { query: { id: '7' } })).toBe(
        false,
      );
      expect(
        await allows('pmu-user', status, { query: { id: ['5', '7'] } }),
      ).toBe(false);
      expect(await allows('icat-admin', status, {})).toBe(false);
    });
  });

  describe('countries', () => {
    const rule = PmuAccess(PMU_PORTAL_ROLES, 'country');

    it.each([
      ['pmu-user', 10, {}, true],
      ['pmu-user', 10, { institution: { id: OWN } }, true],
      ['pmu-user', 10, { institution: { id: OTHER } }, false],
      ['pmu-user', 10, { institution: null }, false],
      ['pmu-user', 20, { institution: { id: OWN } }, false],
      ['pmu-user', 30, { institution: { id: OWN } }, false],
      ['no-institution', 30, {}, false],
      ['icat-user', 20, { institution: null }, true],
    ])(
      '%s changing country %d with %j: %s',
      async (name, id, dto, expected) => {
        expect(
          await allows(name as string, rule, {
            params: { id: String(id) },
            body: dto,
          }),
        ).toBe(expected);
        expect(
          await allows(name as string, rule, {
            body: { id, ...(dto as object) },
          }),
        ).toBe(expected);
      },
    );

    it('reads countryId from the path', async () => {
      expect(
        await allows('pmu-user', rule, { params: { countryId: '10' } }),
      ).toBe(true);
      expect(
        await allows('pmu-user', rule, { params: { countryId: '20' } }),
      ).toBe(false);
    });
  });

  describe('methodologies', () => {
    const rule = PmuAccess(PMU_PORTAL_ROLES, 'methodology');

    it.each([
      ['pmu-user', { params: { id: '100' }, body: { isActive: 2 } }, true],
      ['pmu-user', { params: { id: '200' }, body: { isActive: 2 } }, false],
      [
        'pmu-user',
        { params: { id: '200' }, body: { country: { id: 10 } } },
        false,
      ],
      [
        'pmu-user',
        { params: { id: '100' }, body: { country: { id: 20 } } },
        false,
      ],
      ['pmu-user', { params: { id: '100' }, body: { country: null } }, false],
      ['pmu-user', { body: { country: { id: 10 } } }, true],
      ['pmu-user', { body: { country: { id: 20 } } }, false],
      ['icat-user', { params: { id: '200' }, body: {} }, true],
      ['icat-user', { params: { id: '300' }, body: {} }, false],
      ['icat-admin', { params: { id: '300' }, body: {} }, true],
    ])('%s with %j: %s', async (name, request, expected) => {
      expect(await allows(name as string, rule, request as Request)).toBe(
        expected,
      );
    });
  });

  describe('institutions', () => {
    const rule = PmuAccess([ICATAdmin, ICATUser, PMUAdmin], 'institution');

    it.each([
      [
        'pmu-admin',
        { params: { id: '1' }, body: { countries: [{ id: 10 }] } },
        true,
      ],
      [
        'pmu-admin',
        { params: { id: '1' }, body: { countries: [{ id: 20 }] } },
        false,
      ],
      ['pmu-admin', { params: { id: '2' }, body: {} }, false],
      ['pmu-admin', { body: { name: 'New' } }, true],
      ['pmu-admin', { body: { id: 2, name: 'Taken over' } }, false],
      ['pmu-user', { params: { id: '1' }, body: {} }, false],
      [
        'icat-user',
        { params: { id: '2' }, body: { countries: [{ id: 20 }] } },
        true,
      ],
    ])('%s with %j: %s', async (name, request, expected) => {
      expect(await allows(name as string, rule, request as Request)).toBe(
        expected,
      );
    });
  });
});
