import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Country } from 'src/country/entity/country.entity';
import { LearningMaterialSector } from 'src/learning-material/entity/learning-material-sector.entity';
import { LearningMaterialUserType } from 'src/learning-material/entity/learning-material-usertype.entity';
import { LearningMaterial } from 'src/learning-material/entity/learning-material.entity';
import { Methodology } from 'src/methodology/entity/methodology.entity';
import { User } from 'src/users/user.entity';
import { CountrySchedulerClient } from './country-scheduler.client';
import { CountrySyncController } from './country-sync.controller';
import { CountrySyncService } from './country-sync.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Country,
      Methodology,
      LearningMaterial,
      LearningMaterialSector,
      LearningMaterialUserType,
    ]),
  ],
  controllers: [CountrySyncController],
  providers: [CountrySyncService, CountrySchedulerClient],
})
export class CountrySyncModule {}
