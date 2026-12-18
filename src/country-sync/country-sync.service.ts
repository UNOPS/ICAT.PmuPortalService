import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Country } from 'src/country/entity/country.entity';
import { LearningMaterialSector } from 'src/learning-material/entity/learning-material-sector.entity';
import { LearningMaterialUserType } from 'src/learning-material/entity/learning-material-usertype.entity';
import { LearningMaterial } from 'src/learning-material/entity/learning-material.entity';
import { Methodology } from 'src/methodology/entity/methodology.entity';
import { describeError, logStructured } from 'src/shared/structured-log';
import { UserTypeNames } from 'src/user-type/user-types-names';
import { User } from 'src/users/user.entity';
import { CountrySchedulerClient } from './country-scheduler.client';

@Injectable()
export class CountrySyncService {
  constructor(
    private readonly scheduler: CountrySchedulerClient,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(Country)
    private readonly countries: Repository<Country>,
    @InjectRepository(Methodology)
    private readonly methodologies: Repository<Methodology>,
    @InjectRepository(LearningMaterial)
    private readonly learningMaterials: Repository<LearningMaterial>,
    @InjectRepository(LearningMaterialSector)
    private readonly learningMaterialSectors: Repository<LearningMaterialSector>,
    @InjectRepository(LearningMaterialUserType)
    private readonly learningMaterialUserTypes: Repository<LearningMaterialUserType>,
  ) {}

  async syncUser(id: number): Promise<void> {
    await this.send('userone', await this.buildUserPayload(id));
  }

  async syncCountry(id: number): Promise<void> {
    await this.send('countryone', await this.findCountry(id));
  }

  async syncMethodology(id: number): Promise<void> {
    const methodology = await this.methodologies.findOne({ where: { id } });
    if (!methodology) {
      throw new NotFoundException('Methodology not found');
    }
    await this.send('methodologyone', methodology);
  }

  async syncCountryMethodologies(countryId: number): Promise<void> {
    await this.send('methodologies', await this.findCountry(countryId));
  }

  async syncLearningMaterial(id: number): Promise<void> {
    await this.send('lerninigMeterialOne', await this.buildLearningMaterialPayload(id));
  }

  async buildUserPayload(id: number): Promise<Record<string, unknown>> {
    const user = await this.users.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (user.userType?.id !== UserTypeNames.CountryAdmin) {
      throw new BadRequestException('Only Country Admins are synced to the country portal');
    }
    const { resetTokenExpiration: _notSent, ...fields } = user;
    return { ...fields, resetToken: '' };
  }

  async buildLearningMaterialPayload(id: number): Promise<Record<string, unknown>> {
    const material = await this.learningMaterials.findOne({ where: { id } });
    if (!material) {
      throw new NotFoundException('Learning material not found');
    }
    const [sectors, userTypes] = await Promise.all([
      this.learningMaterialSectors.find({
        where: { learningMaterial2: { id } },
        loadRelationIds: true,
      }),
      this.learningMaterialUserTypes.find({
        where: { learningMaterial: { id } },
        loadRelationIds: true,
      }),
    ]);

    // Child rows go without PMU ids, which could match unrelated country rows.
    return {
      ...material,
      learningMaterialsector: sectors.map((row) => ({
        uniqueIdentification: row.uniqueIdentification,
        learningMaterial2: { id },
        sector: { id: relationId(row.sector) },
      })),
      learningMaterialusertype: userTypes.map((row) => ({
        uniqueIdentification: row.uniqueIdentification,
        userid: row.userid,
        learningMaterial: { id },
        userType: { id: row.userid },
      })),
    };
  }

  private async findCountry(id: number): Promise<Country> {
    const country = await this.countries.findOne({ where: { id } });
    if (!country) {
      throw new NotFoundException('Country not found');
    }
    return country;
  }

  private async send(target: string, payload: unknown): Promise<void> {
    try {
      await this.scheduler.post(target, payload);
    } catch (error) {
      logStructured('ERROR', 'Country portal sync failed', {
        component: 'country-sync',
        target,
        error: describeError(error),
      });
      throw new BadGatewayException('Saved in PMU, but the country portal sync failed');
    }
  }
}

function relationId(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  return typeof value === 'object' ? (value as { id: number }).id : Number(value);
}
