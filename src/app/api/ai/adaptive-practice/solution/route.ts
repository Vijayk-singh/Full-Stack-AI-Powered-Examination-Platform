import { logApiActivity } from '../../../../../utils/logger';
import { aiController } from '../../../../../controllers/AIController';

export async function GET(req: Request) {
  await logApiActivity(req);
  return aiController.getAdaptivePracticeSolution(req);
}
