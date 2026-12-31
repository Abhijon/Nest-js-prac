import { Global, Module } from '@nestjs/common';

import { RedisService } from '../config/redis.config.js';

// Global, so the whole app shares one Redis connection.
@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
