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

  @Override()
  async updateOne(
    @Request() request,
    @ParsedRequest() req: CrudRequest,
    @ParsedBody() dto: Country,
  ) {
    const coun_sec = dto.countrysector ?? [];

    const old_countrysector =
      (await this.CountryRepo.findOne({ where: { id: dto.id } }))
        ?.countrysector ?? [];

    const removed = old_countrysector.filter(
      (a) => !coun_sec.some((b) => a.sectorId == b.sector?.id),
    );

    // Awaited: an un-awaited failure here is an unhandled rejection, which stops the process.
    for (const row of removed) {
      await this.CountrySectorRepo.delete(row.id);
    }
    const coun = await this.base.updateOneBase(req, dto);
    for (const row of coun_sec) {
      row.countryId = dto.id;
      await this.CountrySectorRepo.save(row);
    }

    return coun;
  }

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

    for (const row of sectors) {
      row.country = { id: coun.id } as Country;
      row.countryId = coun.id;
      await this.CountrySectorRepo.save(row);
    }

    const audit: AuditDto = new AuditDto();
    audit.action = coun.name + ' Country Activated';
    audit.comment = 'Country Activated';
    audit.actionStatus = 'Activated';
    this.auditService.create(audit);

    return coun;
  }

  @Get('country1')
  async getCountry(@Query('countryId') countryId: number): Promise<any> {
    return await this.service.getCountry(countryId);
  }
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
