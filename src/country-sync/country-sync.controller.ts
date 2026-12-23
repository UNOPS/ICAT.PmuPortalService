import { Controller, HttpCode, Param, ParseIntPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { CountrySyncService } from './country-sync.service';
import { PMU_PORTAL_ROLES, PmuAccess } from 'src/auth/decorators/pmu-access.decorator';

@ApiTags('country-sync')
@ApiBearerAuth()
@Controller('country-sync')
export class CountrySyncController {
  constructor(private readonly countrySync: CountrySyncService) {}

  @PmuAccess(PMU_PORTAL_ROLES, 'user')
  @Post('user/:id')
  @HttpCode(204)
  syncUser(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.countrySync.syncUser(id);
  }

  @PmuAccess(PMU_PORTAL_ROLES, 'country')
  @Post('country/:id')
  @HttpCode(204)
  syncCountry(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.countrySync.syncCountry(id);
  }

  @PmuAccess(PMU_PORTAL_ROLES, 'methodology')
  @Post('methodology/:id')
  @HttpCode(204)
  syncMethodology(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.countrySync.syncMethodology(id);
  }

  @PmuAccess(PMU_PORTAL_ROLES, 'country')
  @Post('methodologies/:countryId')
  @HttpCode(204)
  syncCountryMethodologies(
    @Param('countryId', ParseIntPipe) countryId: number,
  ): Promise<void> {
    return this.countrySync.syncCountryMethodologies(countryId);
  }

  @PmuAccess(PMU_PORTAL_ROLES)
  @Post('learning-material/:id')
  @HttpCode(204)
  syncLearningMaterial(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.countrySync.syncLearningMaterial(id);
  }
}
