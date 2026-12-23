import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Country } from 'src/country/entity/country.entity';
import { Methodology } from 'src/methodology/entity/methodology.entity';
import { UserTypeNames } from 'src/user-type/user-types-names';
import { User } from 'src/users/user.entity';
import {
  PMU_ACCESS_KEY,
  PMU_PORTAL_ROLES,
  PmuAccessRule,
  PmuScope,
} from '../decorators/pmu-access.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import {
  canChangeCountry,
  canChangeMethodology,
  canManageUser,
  isActivePortalUser,
  isIcat,
  relationId,
  roleOf,
  toId,
} from '../pmu-scope';
import { isValidApiKey } from '../utils/api-key.util';

const READ_METHODS = ['GET', 'HEAD', 'OPTIONS'];

/**
 * Runs after JwtAuthGuard on every route and applies @PmuAccess().
 *
 * The user is read from the database, not from the token: tokens last ten days,
 * so a changed role or a deactivation has to count before they expire.
 */
@Injectable()
export class PmuAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Country) private readonly countries: Repository<Country>,
    @InjectRepository(Methodology)
    private readonly methodologies: Repository<Methodology>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    if (!request.user) {
      // JwtAuthGuard only lets a request without a user through for a valid service key.
      return isValidApiKey(request);
    }

    const rule: PmuAccessRule = this.reflector.getAllAndOverride<PmuAccessRule>(
      PMU_ACCESS_KEY,
      targets,
    ) ?? {
      roles: READ_METHODS.includes(request.method)
        ? PMU_PORTAL_ROLES
        : [UserTypeNames.ICATAdmin],
    };

    const username = request.user.username;
    const actor = username
      ? await this.users.findOne({ where: { username } })
      : null;
    if (
      !isActivePortalUser(actor) ||
      !rule.roles.includes(roleOf(actor)) ||
      (rule.scope && !(await this.isInScope(actor, rule, request)))
    ) {
      throw new ForbiddenException();
    }
    return true;
  }

  private async isInScope(
    actor: User,
    rule: PmuAccessRule,
    request: any,
  ): Promise<boolean> {
    const body = request.body ?? {};
    if (Array.isArray(body)) {
      return false;
    }
    const targetId = rule.idQuery
      ? request.query?.[rule.idQuery]
      : request.params?.id ?? request.params?.countryId;
    // A body id counts too: creating a record with the id of an existing one overwrites it.
    const ids = [targetId, body.id]
      .filter((id) => id !== undefined && id !== null)
      .map(toId);
    if (
      ids.includes(null) ||
      new Set(ids).size > 1 ||
      (rule.idQuery && !ids.length)
    ) {
      return false;
    }

    const id: number | undefined = ids[0];
    switch (rule.scope) {
      case 'user':
        return this.isUserInScope(actor, id, body);
      case 'country':
        return this.isCountryInScope(actor, id, body);
      case 'methodology':
        return this.isMethodologyInScope(actor, id, body);
      case 'institution':
        return this.isInstitutionInScope(actor, id, body);
    }
  }

  // Each check covers the record as stored and as it will be after the write, so
  // nobody can take over a record or move one of theirs out of reach.

  private async isUserInScope(
    actor: User,
    id: number | undefined,
    body: any,
  ): Promise<boolean> {
    const stored = id ? await this.users.findOne({ where: { id } }) : null;
    const current = {
      typeId: stored?.userType?.id,
      institutionId: stored?.institution?.id,
      countryId: stored?.country?.id,
    };
    if (stored && !(await this.canManage(actor, current))) {
      return false;
    }
    return this.canManage(actor, {
      typeId: this.idAfterWrite(body.userType, current.typeId),
      institutionId: this.idAfterWrite(body.institution, current.institutionId),
      countryId: this.idAfterWrite(body.country, current.countryId),
    });
  }

  private async canManage(
    actor: User,
    target: { typeId?: number; institutionId?: number; countryId?: number },
  ): Promise<boolean> {
    return canManageUser(actor, {
      typeId: target.typeId,
      institutionId: target.institutionId,
      country: await this.findCountry(target.countryId),
    });
  }

  private async isCountryInScope(
    actor: User,
    id: number | undefined,
    body: any,
  ): Promise<boolean> {
    if (isIcat(actor)) {
      return true;
    }
    if (
      id !== undefined &&
      !canChangeCountry(actor, await this.findCountry(id))
    ) {
      return false;
    }
    if (body.institution === undefined) {
      return id !== undefined;
    }
    const own = actor.institution?.id;
    return !!own && relationId(body.institution) === own;
  }

  private async isMethodologyInScope(
    actor: User,
    id: number | undefined,
    body: any,
  ): Promise<boolean> {
    const stored = id
      ? await this.methodologies.findOne({
          where: { id },
          relations: ['country'],
        })
      : null;
    const country = await this.findCountry(stored?.country?.id);
    if (stored && !canChangeMethodology(actor, country)) {
      return false;
    }
    return canChangeMethodology(
      actor,
      body.country === undefined
        ? country
        : await this.findCountry(relationId(body.country)),
    );
  }

  private async isInstitutionInScope(
    actor: User,
    id: number | undefined,
    body: any,
  ): Promise<boolean> {
    if (isIcat(actor)) {
      return true;
    }
    if (id !== undefined && id !== actor.institution?.id) {
      return false;
    }
    // Saving an institution also moves the countries listed in it.
    for (const country of Array.isArray(body.countries) ? body.countries : []) {
      if (
        !canChangeCountry(actor, await this.findCountry(relationId(country)))
      ) {
        return false;
      }
    }
    return true;
  }

  /** A relation left out of the body keeps its stored id; one that is cleared has none. */
  private idAfterWrite(
    sent: unknown,
    storedId: number | undefined,
  ): number | null | undefined {
    return sent === undefined ? storedId : relationId(sent);
  }

  // Never queried without an id: TypeORM drops an empty condition and returns the first row.
  private async findCountry(
    id: number | null | undefined,
  ): Promise<Country | null> {
    return id ? this.countries.findOne({ where: { id } }) : null;
  }
}
