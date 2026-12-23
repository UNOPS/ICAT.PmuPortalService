import { Country } from 'src/country/entity/country.entity';
import { RecordStatus } from 'src/shared/entities/base.tracking.entity';
import { UserTypeNames } from 'src/user-type/user-types-names';
import { User } from 'src/users/user.entity';
import {
  ICAT_ROLES,
  PMU_PORTAL_ROLES,
} from './decorators/pmu-access.decorator';

/** User types each role may create, edit and (de)activate: the ones the PMU web offers it. */
const MANAGED_USER_TYPES: Record<number, UserTypeNames[]> = {
  [UserTypeNames.ICATAdmin]: [
    UserTypeNames.ICATAdmin,
    UserTypeNames.ICATUser,
    UserTypeNames.PMUAdmin,
    UserTypeNames.PMUUser,
    UserTypeNames.CountryAdmin,
  ],
  [UserTypeNames.ICATUser]: [
    UserTypeNames.ICATUser,
    UserTypeNames.PMUAdmin,
    UserTypeNames.PMUUser,
    UserTypeNames.CountryAdmin,
  ],
  [UserTypeNames.PMUAdmin]: [UserTypeNames.PMUUser, UserTypeNames.CountryAdmin],
  [UserTypeNames.PMUUser]: [UserTypeNames.CountryAdmin],
};

export function roleOf(actor: User): UserTypeNames | undefined {
  return actor?.userType?.id;
}

export function isIcat(actor: User): boolean {
  return ICAT_ROLES.includes(roleOf(actor));
}

/** Id of a relation sent as an object or a plain id. `undefined`: not sent. `null`: cleared or not an id. */
export function relationId(value: unknown): number | null | undefined {
  if (value === undefined) {
    return undefined;
  }
  return toId(
    typeof value === 'object' && value !== null
      ? (value as { id?: unknown }).id
      : value,
  );
}

export function toId(value: unknown): number | null {
  const isId = typeof value === 'number' || typeof value === 'string';
  return isId && /^\d+$/.test(String(value)) ? Number(value) : null;
}

/** Tokens last ten days, so this is checked against the stored user, not the token. */
export function isActivePortalUser(user: User | null): boolean {
  return (
    user?.status === RecordStatus.Active &&
    PMU_PORTAL_ROLES.includes(roleOf(user))
  );
}

export function canChangeCountry(
  actor: User,
  country: Country | null,
): boolean {
  if (isIcat(actor)) {
    return true;
  }
  const own = actor.institution?.id;
  return !!own && country?.institution?.id === own;
}

/** A methodology without a country is a template shared by all of them. */
export function canChangeMethodology(
  actor: User,
  country: Country | null,
): boolean {
  return country
    ? canChangeCountry(actor, country)
    : roleOf(actor) === UserTypeNames.ICATAdmin;
}

export interface UserPlacement {
  typeId: number | undefined;
  institutionId: number | undefined;
  country: Country | null;
}

export function canManageUser(actor: User, target: UserPlacement): boolean {
  if (!(MANAGED_USER_TYPES[roleOf(actor)] ?? []).includes(target.typeId)) {
    return false;
  }
  if (isIcat(actor)) {
    return true;
  }
  if (target.typeId === UserTypeNames.CountryAdmin) {
    return canChangeCountry(actor, target.country);
  }
  const own = actor.institution?.id;
  return !!own && target.institutionId === own;
}
