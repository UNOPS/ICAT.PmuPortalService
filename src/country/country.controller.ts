import { Body, Controller, Get, Post, Query, Request } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Crud,
  CrudController,
  CrudRequest,
  Override,
  ParsedBody,
  ParsedRequest,
} from '@nestjsx/crud';
import { AuditService } from 'src/audit/audit.service';
import { AuditDto } from 'src/audit/dto/audit-dto';
import { Repository } from 'typeorm';
import { CountryService } from './country.service';
import { CountrySector } from './entity/country-sector.entity';
import { Country } from './entity/country.entity';
import { ServiceAuth } from 'src/auth/decorators/service-auth.decorator';
import { ICAT_ROLES, PMU_PORTAL_ROLES, PmuAccess } from 'src/auth/decorators/pmu-access.decorator';

@Crud({
  model: {
    type: Country,
  },
  routes: {
    getManyBase: { decorators: [ServiceAuth()] },
  },
  query: {
    join: {
      countrysector: {
        eager: true,
      },
      sector: {
        eager: true,
      },
      institution: {
        eager: true,
      },
    },
  },
})
@Controller('country')
export class CountryController implements CrudController<Country> {
  constructor(
    public service: CountryService,
    @InjectRepository(Country)
    public CountryRepo: Repository<Country>,
    @InjectRepository(CountrySector)
    public CountrySectorRepo: Repository<CountrySector>,
    private readonly auditService: AuditService,
  ) {}

  get base(): CrudController<Country> {
    return this;
  }

  @PmuAccess(PMU_PORTAL_ROLES, 'country')
  @Override()
  async updateOne(
    @Request() request,
    @ParsedRequest() req: CrudRequest,
    @ParsedBody() dto: Country,
  ) {
    // The path decides which country changes, whatever id the body carries.
    const id = Number(request.params.id);
    const sectors = dto.countrysector ?? [];
    // Saved separately below: saving the country with them would move rows of other countries here.
    dto.countrysector = undefined;
    const stored = await this.CountrySectorRepo.find({ where: { countryId: id } });

    // Awaited: an un-awaited failure here is an unhandled rejection, which stops the process.
    for (const row of stored.filter((a) => !sectors.some((b) => a.sectorId == b.sector?.id))) {
      await this.CountrySectorRepo.delete(row.id);
    }
    const coun = await this.base.updateOneBase(req, dto);
    await this.saveSectors(id, sectors, stored);

    return coun;
  }

  @PmuAccess(PMU_PORTAL_ROLES, 'country')
  @Override()
  async createOne(
    @Request() request,
    @ParsedRequest() req: CrudRequest,
    @ParsedBody() dto: Country,
  ): Promise<Country> {
    dto.isSystemUse = true;

    // The sector rows need the new country's id, so they are saved after the country.
    const sectors = dto.countrysector ?? [];
    dto.countrysector = undefined;
    const coun = await this.base.createOneBase(req, dto);

    const stored = await this.CountrySectorRepo.find({ where: { countryId: coun.id } });
    await this.saveSectors(coun.id, sectors, stored);

    const audit: AuditDto = new AuditDto();
    audit.action = coun.name + ' Country Activated';
    audit.comment = 'Country Activated';
    audit.actionStatus = 'Activated';
    this.auditService.create(audit);

    return coun;
  }

  private async saveSectors(
    countryId: number,
    rows: CountrySector[],
    stored: CountrySector[],
  ): Promise<void> {
    for (const row of rows) {
      // An id from another country would move that country's row to this one.
      if (!stored.some((a) => a.id === Number(row.id))) {
        delete row.id;
      }
      row.country = { id: countryId } as Country;
      row.countryId = countryId;
      await this.CountrySectorRepo.save(row);
    }
  }

  @Get('country1')
  async getCountry(@Query('countryId') countryId: number): Promise<any> {
    return await this.service.getCountry(countryId);
  }

  @PmuAccess(ICAT_ROLES)
  @Post('oneCountry')
  async updatecountry(@Body() dto: Country) {
    await this.CountryRepo.save(dto);
  }

  @ServiceAuth()
  @Get('country-sector')
  async getCountrySector(): Promise<any> {
    return this.CountrySectorRepo.find();
  }
}
