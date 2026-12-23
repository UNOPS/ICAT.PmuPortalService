import { Controller, Get, Query, Request } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Crud,
  CrudController,
  CrudRequest,
  Override,
  ParsedBody,
  ParsedRequest,
} from '@nestjsx/crud';
import { Sector } from 'src/master-data/sector/sector.entity';
import { UserType } from 'src/users/user.type.entity';
import { Repository } from 'typeorm';
import { LearningMaterialSector } from './entity/learning-material-sector.entity';
import { LearningMaterialUserType } from './entity/learning-material-usertype.entity';
import { request } from 'http';
import { LearningMaterial } from './entity/learning-material.entity';
import { LearningMaterialSectorService } from './learning-material-sector.service';
import { LearningMaterialUsreTypeService } from './learning-material-usertype.service';
import { LearningMaterialService } from './learning-material.service';
import { ServiceAuth } from 'src/auth/decorators/service-auth.decorator';
import { PMU_PORTAL_ROLES, PmuAccess } from 'src/auth/decorators/pmu-access.decorator';

@Crud({
  model: {
    type: LearningMaterial,
  },
  routes: {
    getManyBase: { decorators: [ServiceAuth()] },
  },
  query: {
    join: {
      learningMaterialsector: {
        eager: true,
      },
      learningMaterialusertype: {
        eager: true,
      },
      sector: {
        eager: true,
      },
    },
  },
})
@Controller('learning-material')
export class LearningMaterialController
  implements CrudController<LearningMaterial>
{
  constructor(
    public service: LearningMaterialService,
    public typeService: LearningMaterialUsreTypeService,
    public sectorService: LearningMaterialSectorService,
    @InjectRepository(LearningMaterial)
    public LearningMaterialRepo: Repository<LearningMaterial>,
    @InjectRepository(Sector)
    public SectorRepo: Repository<Sector>,
    @InjectRepository(LearningMaterialSector)
    public LearningMaterialSectorRepo: Repository<LearningMaterialSector>,
    @InjectRepository(LearningMaterialUserType)
    public LearningMaterialUserTypeRepo: Repository<LearningMaterialUserType>,
  ) {}

  get base(): CrudController<LearningMaterial> {
    return this;
  }

  @Get(
    'learning-material/learning-materialinfo/:page/:limit/:filterText/:typeId/:sectorId/:sortOrder/:sortType',
  )
  async getLearningMaterialDetails(
    @Request() request,
    @Query('page') page: number,
    @Query('limit') limit: number,
    @Query('filterText') filterText: string,
    @Query('typeId') typeId: number,
    @Query('sectorId') sectorId: number,
    @Query('sortOrder') sortOrder: number,
    @Query('sortType') sortType: number,
  ): Promise<any> {
    return await this.service.getlearningmaterialdetails(
      {
        limit: limit,
        page: page,
      },
      filterText,
      typeId,
      sectorId,
      sortOrder,
      sortType,
    );
  }

  @PmuAccess(PMU_PORTAL_ROLES)
  @Override()
  async deleteOne(@ParsedRequest() req: CrudRequest) {
    const id = req.parsed.paramsFilter;
    const lmId = req.parsed.paramsFilter[0].value;
    const res = await this.service.softDelete(lmId);
    return 1;
  }

  @PmuAccess(PMU_PORTAL_ROLES)
  @Override()
  async createOne(
    @Request() request,
    @ParsedRequest() req: CrudRequest,
    @ParsedBody() dto: LearningMaterial,
  ): Promise<LearningMaterial> {
    const lm = await this.base.createOneBase(req, dto);
    const sectors = dto.learningMaterialsector ?? [];
    const userTypes = dto.learningMaterialusertype ?? [];

    const sectorId = sectors[0]?.sector?.id;
    const userTypeId = userTypes[0]?.userType?.id;
    const material = { id: lm.id } as LearningMaterial;

    lm.learningMaterialsector = [];
    for (const row of sectors) {
      row.learningMaterial2 = material;
      row.sector = { id: sectorId } as Sector;
      lm.learningMaterialsector.push(
        await this.LearningMaterialSectorRepo.save(row),
      );
    }

    lm.learningMaterialusertype = [];
    for (const row of userTypes) {
      row.learningMaterial = material;
      row.userid = userTypeId;
      // PMU's user_type table only has ids 1-5; `userid` keeps the real id.
      row.userType = userTypeId > 5 ? null : ({ id: userTypeId } as UserType);
      lm.learningMaterialusertype.push(
        await this.LearningMaterialUserTypeRepo.save(row),
      );
    }

    return lm;
  }

  @ServiceAuth()
  @Get('user-type')
  public async getalluserType() {
    return this.typeService.getdatails();
  }

  @ServiceAuth()
  @Get('sector')
  public async getallsector() {
    return this.sectorService.getdatails();
  }
}
