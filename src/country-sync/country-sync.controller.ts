import { Controller, HttpCode, Param, ParseIntPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { CountrySyncService } from './country-sync.service';

@ApiTags('country-sync')
@ApiBearerAuth()
@Controller('country-sync')
export class CountrySyncController {
  constructor(private readonly countrySync: CountrySyncService) {}

  @Post('user/:id')
  @HttpCode(204)
  syncUser(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.countrySync.syncUser(id);
  }

  @Post('country/:id')
  @HttpCode(204)
  syncCountry(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.countrySync.syncCountry(id);
  }

  @Post('methodology/:id')
  @HttpCode(204)
  syncMethodology(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.countrySync.syncMethodology(id);
  }

  @Post('methodologies/:countryId')
  @HttpCode(204)
  syncCountryMethodologies(
    @Param('countryId', ParseIntPipe) countryId: number,
  ): Promise<void> {
    return this.countrySync.syncCountryMethodologies(countryId);
  }

  @Post('learning-material/:id')
  @HttpCode(204)
  syncLearningMaterial(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.countrySync.syncLearningMaterial(id);
  }
}
