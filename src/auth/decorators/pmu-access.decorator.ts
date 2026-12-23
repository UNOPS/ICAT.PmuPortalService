import { SetMetadata } from '@nestjs/common';
import { UserTypeNames } from 'src/user-type/user-types-names';

export const PMU_ACCESS_KEY = 'pmuAccess';

export const ICAT_ROLES = [UserTypeNames.ICATAdmin, UserTypeNames.ICATUser];

/** Everyone who can open the PMU web. Country Admins only have an account here to be synced. */
export const PMU_PORTAL_ROLES = [
  ...ICAT_ROLES,
  UserTypeNames.PMUAdmin,
  UserTypeNames.PMUUser,
];

/** Kind of record a write touches: PMU Admins and PMU Users may only change those of their own institution. */
export type PmuScope = 'user' | 'country' | 'methodology' | 'institution';

export interface PmuAccessRule {
  roles: UserTypeNames[];
  scope?: PmuScope;
  /** Query parameter with the record's id, on routes that don't have it in the path. */
  idQuery?: string;
}

/**
 * Who may call a route. Without it, reads are open to every PMU portal role and
 * writes only to ICAT Admins, so a new route is closed until someone opens it.
 */
export const PmuAccess = (
  roles: UserTypeNames[],
  scope?: PmuScope,
  idQuery?: string,
) => SetMetadata(PMU_ACCESS_KEY, { roles, scope, idQuery } as PmuAccessRule);
