import { BadGatewayException, BadRequestException, NotFoundException } from '@nestjs/common';

import { CountrySchedulerClient } from './country-scheduler.client';
import { CountrySyncService } from './country-sync.service';

type RepoMock = { findOne: jest.Mock; find: jest.Mock };
const repo = (): RepoMock => ({ findOne: jest.fn(), find: jest.fn() });

describe('CountrySyncService', () => {
  let scheduler: { post: jest.Mock };
  let users: RepoMock;
  let countries: RepoMock;
  let methodologies: RepoMock;
  let materials: RepoMock;
  let materialSectors: RepoMock;
  let materialUserTypes: RepoMock;
  let service: CountrySyncService;
  let stderr: jest.SpyInstance;

  beforeEach(() => {
    scheduler = { post: jest.fn().mockResolvedValue(undefined) };
    [users, countries, methodologies, materials, materialSectors, materialUserTypes] = [
      repo(), repo(), repo(), repo(), repo(), repo(),
    ];
    service = new CountrySyncService(
      scheduler as unknown as CountrySchedulerClient,
      users as any,
      countries as any,
      methodologies as any,
      materials as any,
      materialSectors as any,
      materialUserTypes as any,
    );
    stderr = jest.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });

  afterEach(() => jest.restoreAllMocks());

  describe('syncUser', () => {
    const countryAdmin = {
      id: 5,
      uniqueIdentification: 'u-5',
      userType: { id: 2, name: 'Country Admin' },
      country: { id: 9 },
      institution: { id: 1 },
      mrvInstitution: 'Ministry',
      status: 0,
      password: 'hash',
      salt: 'salt',
      resetToken: 'pmu-reset-token',
      resetTokenExpiration: new Date(),
    };

    it('sends the DB copy with password and salt but no reset token', async () => {
      users.findOne.mockResolvedValue({ ...countryAdmin });
      await service.syncUser(5);
      expect(users.findOne).toHaveBeenCalledWith({ where: { id: 5 } });
      const [target, payload] = scheduler.post.mock.calls[0];
      expect(target).toBe('userone');
      expect(payload).toMatchObject({
        id: 5,
        uniqueIdentification: 'u-5',
        userType: { id: 2 },
        country: { id: 9 },
        password: 'hash',
        salt: 'salt',
        resetToken: '',
      });
      expect(payload).not.toHaveProperty('resetTokenExpiration');
    });

    it('refuses users that are not Country Admins', async () => {
      users.findOne.mockResolvedValue({ ...countryAdmin, userType: { id: 1 } });
      await expect(service.syncUser(5)).rejects.toBeInstanceOf(BadRequestException);
      expect(scheduler.post).not.toHaveBeenCalled();
    });

    it('404s an unknown user', async () => {
      users.findOne.mockResolvedValue(null);
      await expect(service.syncUser(5)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  it('sends the country for countryone and for methodologies', async () => {
    const country = { id: 9, uniqueIdentification: 'c-9', countrysector: [] };
    countries.findOne.mockResolvedValue(country);
    await service.syncCountry(9);
    await service.syncCountryMethodologies(9);
    expect(scheduler.post.mock.calls).toEqual([
      ['countryone', country],
      ['methodologies', country],
    ]);
  });

  it('sends the methodology for methodologyone', async () => {
    const methodology = { id: 3, uniqueIdentification: 'm-3', isActive: 2 };
    methodologies.findOne.mockResolvedValue(methodology);
    await service.syncMethodology(3);
    expect(scheduler.post).toHaveBeenCalledWith('methodologyone', methodology);
  });

  it('builds the learning material with its rows, without their PMU ids', async () => {
    materials.findOne.mockResolvedValue({ id: 4, uniqueIdentification: 'lm-4', documentName: 'a.pdf' });
    materialSectors.find.mockResolvedValue([
      { id: 40, uniqueIdentification: 'lms-40', learningMaterial2: 4, sector: 6 },
    ]);
    materialUserTypes.find.mockResolvedValue([
      { id: 41, uniqueIdentification: 'lmu-41', learningMaterial: 4, userType: null, userid: 7 },
    ]);

    await service.syncLearningMaterial(4);

    expect(materialSectors.find).toHaveBeenCalledWith({
      where: { learningMaterial2: { id: 4 } },
      loadRelationIds: true,
    });
    expect(scheduler.post).toHaveBeenCalledWith('lerninigMeterialOne', {
      id: 4,
      uniqueIdentification: 'lm-4',
      documentName: 'a.pdf',
      learningMaterialsector: [
        { uniqueIdentification: 'lms-40', learningMaterial2: { id: 4 }, sector: { id: 6 } },
      ],
      learningMaterialusertype: [
        { uniqueIdentification: 'lmu-41', userid: 7, learningMaterial: { id: 4 }, userType: { id: 7 } },
      ],
    });
  });

  it('turns a scheduler failure into a 502 and logs it without the payload', async () => {
    countries.findOne.mockResolvedValue({ id: 9 });
    scheduler.post.mockRejectedValue(new Error('Country Scheduler answered 500'));
    await expect(service.syncCountry(9)).rejects.toBeInstanceOf(BadGatewayException);
    const line = JSON.parse(String(stderr.mock.calls[0][0]));
    expect(line).toMatchObject({
      severity: 'ERROR',
      component: 'country-sync',
      target: 'countryone',
      error: { message: 'Country Scheduler answered 500' },
    });
  });
});
