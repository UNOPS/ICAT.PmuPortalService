import { Controller } from '@nestjs/common';
import { Crud, CrudController } from '@nestjsx/crud';
import { MitigationActionType } from './mitigation-action.entity';
import { MitigationActionService } from './mitigation-action.service';
import { ServiceAuth } from 'src/auth/decorators/service-auth.decorator';

@Crud({
  model: {
    type: MitigationActionType,
  },
  routes: {
    getManyBase: { decorators: [ServiceAuth()] },
  },
})
@Controller('mitigation-action')
export class MitigationActionController
  implements CrudController<MitigationActionType>
{
  constructor(public service: MitigationActionService) {}
}
