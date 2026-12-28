
import { Injectable } from '@nestjs/common';

@Injectable()
export class HealthService {
  checkHealth() {
    return {
      status: 'ok',
      message: 'NestJS API is running and healthy',
      timestamp: new Date().toISOString(),
    };
  }
}
