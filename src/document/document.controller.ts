import { DocumentOwner } from './entity/document-owner.entity';
import { editFileName, fileLocation } from './entity/file-upload.utils';
import { FileInterceptor } from '@nestjs/platform-express';
import { DocumentService } from './document.service';
import { Crud, CrudController, CrudRequest } from '@nestjsx/crud';
import { Documents } from './entity/document.entity';
import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Post,
  UploadedFile,
  UseInterceptors,
  Body,
  Param,
  ParseIntPipe,
  Req,
  Get,
  StreamableFile,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request, Response } from 'express';
import { join } from 'path';
import { createReadStream } from 'fs';
import { Public } from 'src/auth/decorators/public.decorator';
import { contentDisposition } from './content-disposition.util';
import { PMU_PORTAL_ROLES, PmuAccess } from 'src/auth/decorators/pmu-access.decorator';
import { isActivePortalUser } from 'src/auth/pmu-scope';
import { User } from 'src/users/user.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
const multer = require('multer');

@Crud({
  model: {
    type: Documents,
  },
})
@Controller('document')
export class DocumentController implements CrudController<Documents> {
  constructor(
    public service: DocumentService,
    private readonly jwtService: JwtService,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  @PmuAccess(PMU_PORTAL_ROLES)
  @Post('upload')
  uploadFile(@Body() file: Documents) {}

  @PmuAccess(PMU_PORTAL_ROLES)
  @Post('upload2/:oid/:owner')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: multer.diskStorage({
        destination: fileLocation,
        filename: editFileName,
      }),
    }),
  )
  async uploadFile2(
    @UploadedFile() file,
    @Req() req: CrudRequest,
    @Param('oid') oid,
    @Param('owner') owner,
  ) {
    const docowner: DocumentOwner = (<any>DocumentOwner)[owner];
    const path = join(owner, oid, file.filename);
    const doc = new Documents();
    doc.documentOwnerId = oid;
    doc.documentOwner = docowner;
    // Browsers send the name as UTF-8, but multer (busboy) decodes it as Latin-1.
    doc.fileName = Buffer.from(file.originalname, 'latin1').toString('utf8');
    doc.mimeType = file.mimetype;
    doc.relativePath = path;

    const newdoc = this.service.saveDocument(doc);
  }

  @PmuAccess(PMU_PORTAL_ROLES)
  @Post('upload3/:oid')
  @UseInterceptors(FileInterceptor('file'))
  uploadFile3(@UploadedFile() file, @Param('oid') oid) {}

  @PmuAccess(PMU_PORTAL_ROLES)
  @Post('delete/:docId')
  async deleteDoc(@Param('docId') docId: number) {
    return await this.service.deleteDocument(docId);
  }

  @Get('getDocument/:oid/:owner')
  async getDocuments(
    @Param('oid') oid: number,
    @Param('owner') owner: DocumentOwner,
  ) {
    const docowner: DocumentOwner = (<any>DocumentOwner)[owner];
    return await this.service.getDocuments(oid, docowner);
  }

  // Public for learning materials linked from the country portals; other documents need a JWT.
  @Public()
  @Get('downloadDocument/:state/:did')
  async downloadDocuments(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Param('did', ParseIntPipe) did: number,
    @Param('state') state: string,
  ): Promise<StreamableFile> {
    if (state !== 'attachment' && state !== 'inline') {
      throw new BadRequestException('state must be attachment or inline');
    }

    const doc = await this.service.getDocumentOrFail(did);
    if (Number(doc.documentOwner) !== DocumentOwner.LearningMaterial) {
      await this.assertPmuUser(req);
    }

    const filePath = await this.service.resolveStoredFile(doc.relativePath);
    res.set({
      'Content-Type': doc.mimeType || 'application/octet-stream',
      'Content-Disposition': contentDisposition(state, doc.fileName),
      'X-Content-Type-Options': 'nosniff',
    });

    return new StreamableFile(createReadStream(filePath));
  }

  private async assertPmuUser(req: Request): Promise<void> {
    const header = req.headers.authorization;
    const token =
      typeof header === 'string' && header.startsWith('Bearer ')
        ? header.slice('Bearer '.length).trim()
        : '';
    if (!token) {
      throw new UnauthorizedException();
    }
    let username: string;
    try {
      username = (await this.jwtService.verifyAsync(token)).usr;
    } catch {
      throw new UnauthorizedException();
    }
    const user = username ? await this.users.findOne({ where: { username } }) : null;
    if (!isActivePortalUser(user)) {
      throw new ForbiddenException();
    }
  }
}
