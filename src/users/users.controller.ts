import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
} from '@nestjs/common';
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
import { Institution } from 'src/institution/institution.entity';
import { Repository } from 'typeorm';
import { CreateUserDto } from './dto/create-user.dto';
import { User, USER_CREDENTIAL_FIELDS } from './user.entity';
import { UsersService } from './users.service';
import { ServiceAuth } from 'src/auth/decorators/service-auth.decorator';
import { PMU_PORTAL_ROLES, PmuAccess } from 'src/auth/decorators/pmu-access.decorator';

@Crud({
  model: {
    type: User,
  },
  routes: {
    exclude: ['createManyBase', 'replaceOneBase'],
  },
  query: {
    join: {
      institution: {
        eager: true,
      },
      userType: {
        eager: true,
      },
      country: {
        eager: true,
      },
    },
  },
})
@Controller('users')
export class UsersController implements CrudController<User> {
  constructor(
    public service: UsersService,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Institution)
    private readonly institutionRepository: Repository<Institution>,

    private readonly auditService: AuditService,
  ) {}

  @PmuAccess(PMU_PORTAL_ROLES, 'user')
  @Post()
  create(@Body() createUserDto: CreateUserDto): Promise<User> {
    const audit: AuditDto = new AuditDto();
    audit.action = createUserDto.firstName + ' User Created';
    audit.comment = 'User Created';
    audit.actionStatus = 'Created';
    this.auditService.create(audit);

    return this.service.create(createUserDto);
  }

  @PmuAccess(PMU_PORTAL_ROLES, 'user', 'id')
  @Patch('changeStatus')
  changeStatus(
    @Query('id') id: number,
    @Query('status') status: number,
  ): Promise<User> {
    return this.service.chnageStatus(id, status);
  }

  @ServiceAuth()
  @Get('findUserBy')
  async findUserByUserType(@Request() request): Promise<any> {
    return await this.service.findUserByUserType();
  }

  @Get(':id')
  async findOne(@Param('id') id: any): Promise<User> {
    return await this.service.findOne({ where: { id: id } });
  }

  @Get('isUserAvailable/:userName')
  async isUserAvailable(@Param('userName') userName: string): Promise<boolean> {
    return await this.service.isUserAvailable(userName);
  }

  @Get('findUserByUserName/:userName')
  async findUserByUserName(@Param('userName') userName: string): Promise<any> {
    return await this.service.findUserByUserName(userName);
  }

  @PmuAccess(PMU_PORTAL_ROLES, 'user')
  @Delete(':id')
  remove(@Param('id') id: number): Promise<void> {
    return this.service.remove(id);
  }

  get base(): CrudController<User> {
    return this;
  }

  @PmuAccess(PMU_PORTAL_ROLES, 'user')
  @Override()
  updateOne(@ParsedRequest() req: CrudRequest, @ParsedBody() dto: User) {
    for (const field of USER_CREDENTIAL_FIELDS) {
      delete dto[field];
    }
    return this.base.updateOneBase(req, dto);
  }

  @Override()
  async getMany(@ParsedRequest() req: CrudRequest, @Request() req2) {
    const userList = this.base.getManyBase(req);
    return userList;
  }

  @Get('AllUserDetails/userDetalils/:page/:limit/:filterText/:userTypeId')
  async AllUserDetails(
    @Request() request,
    @Query('page') page: number,
    @Query('limit') limit: number,
    @Query('filterText') filterText: string,
    @Query('userTypeId') userTypeId: number,
  ): Promise<any> {
    return await this.service.getUserDetails(
      {
        limit: limit,
        page: page,
      },
      filterText,
      userTypeId,
    );
  }

  @Get('AllUserDetails/userDetalils/:page/:limit/:filterText/:userTypeId')
  async getUserList(
    @Request() request,
    @Query('page') page: number,
    @Query('limit') limit: number,
    @Query('userTypeId') filterText: string,
    @Query('userTypeId') userTypeId: number,
  ): Promise<any> {
    return await this.service.getUserDetails(
      {
        limit: limit,
        page: page,
      },
      filterText,
      userTypeId,
    );
  }
}
