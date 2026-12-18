import { ConfigService } from '@nestjs/config';
import { BadRequestException } from '@nestjs/common';
import { extname, join } from 'path';
import { isDocumentOwnerName } from './document-owner.entity';
const path = require('path');
const fs = require('fs');

export class FileUpload {
  constructor(private configService: ConfigService) {}

  getStaticFolderName() {
    return this.configService.get<string>('staticFolederName');
  }

  getbaseUrl() {
    return process.env.BASE_URL;
  }
}

export const editFileName = (req, file, callback) => {
  const fileExtName = extname(file.originalname);
  const randomName = Array(8)
    .fill(null)
    .map(() => Math.round(Math.random() * 16).toString(16))
    .join('');
  callback(null, `${randomName}${fileExtName}`);
};

export const statticFileLocation = 'static-files';

export const fileLocation = (req, file, callback) => {
  const { owner, oid } = req.params;
  if (!isDocumentOwnerName(owner) || !/^\d+$/.test(oid)) {
    callback(new BadRequestException('Invalid document owner or id'), '');
    return;
  }
  const dir = join(statticFileLocation, owner, oid);

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(
      dir,
      {
        recursive: true,
      },
      (e) => {},
    );
  }
  callback(null, dir);
};
