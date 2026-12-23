import { SetMetadata } from '@nestjs/common';
import { UserTypeNames } from 'src/user-type/user-types-names';

export const PMU_ACCESS_KEY = 'pmuAccess';

export const ICAT_ROLES = [UserTypeNames.ICATAdmin, UserTypeNames.ICATUser];

export const PMU_PORTAL_ROLES = [
  ...ICAT_ROLES,
  UserTypeNames.PMUAdmin,
  UserTypeNames.PMUUser,
];

export type PmuScope = 'user' | 'country' | 'methodology' | 'institution';

export interface PmuAccessRule {
  roles: UserTypeNames[];
  scope?: PmuScope;
  idQuery?: string;
}

/** Without it, portal roles can read and only ICAT Admins can write. */
export const PmuAccess = (
  roles: UserTypeNames[],
  scope?: PmuScope,
  idQuery?: string,
) => SetMetadata(PMU_ACCESS_KEY, { roles, scope, idQuery } as PmuAccessRule);
