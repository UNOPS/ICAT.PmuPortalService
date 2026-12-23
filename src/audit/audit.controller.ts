import { Controller, Get, Query } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Crud, CrudController } from '@nestjsx/crud';
import { Repository } from 'typeorm';
import { AuditService } from './audit.service';
import { Audit } from './entity/audit.entity';

@Crud({
  model: {
    type: Audit,
  },
  // Read-only: entries are written by the services, never by a client.
  routes: { only: ['getManyBase', 'getOneBase'] },
  query: {
    join: {
      country: {
        eager: true,
      },
      user: {
        eager: true,
      },
    },
  },
})
@Controller('audit')
export class AuditController implements CrudController<Audit> {
  constructor(
    public service: AuditService,
    @InjectRepository(Audit)
    private readonly projectRepository: Repository<Audit>,
    public configService: ConfigService,
  ) {}

  get base(): CrudController<Audit> {
    return this;
  }

  @Get(
    'audit/auditinfo/:page/:limit/:userTypeId/:action/:editedOn/:filterText/:institutionId',
  )
  async getAuditDetails(
    @Query('page') page: number,
    @Query('limit') limit: number,
    @Query('userTypeId') userTypeId: string,
    @Query('action') action: string,
    @Query('editedOn') editedOn: string,
    @Query('filterText') filterText: string,
    @Query('institutionId') institutionId: number,
  ): Promise<any> {
    return await this.service.getAuditDetails(
      {
        limit: limit,
        page: page,
      },
      filterText,
      userTypeId,
      action,
      editedOn,
      institutionId,
    );
  }
}
