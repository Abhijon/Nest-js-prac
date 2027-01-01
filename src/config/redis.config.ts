import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

// Redis is only a cache. If it is down, these methods never throw,
// so the app keeps working with MongoDB.
@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly client: Redis;

  constructor(private readonly configService: ConfigService) {
    const redisUrl = this.configService.get<string>('REDIS_URL');

    if (!redisUrl) {
      throw new Error('REDIS_URL environment variable is missing');
    }

    this.client = new Redis(redisUrl, {
      // Fail quickly when Redis is down, so customers don't wait.
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 5000,
      commandTimeout: 1000,
    });

    this.client.on('ready', () => {
      console.log('Redis connected successfully!');       
    });

    // Without this listener, connection errors are not handled.
    this.client.on('error', (error: Error) => {
      console.error('Redis error:', error.message);
    });
  }

  // Returns null when the key is not saved or Redis is down.
  async get<T>(key: string): Promise<T | null> {
    try {
      const value = await this.client.get(key);

      return value === null ? null : (JSON.parse(value) as T);
    } catch (error) {
      this.logError('GET', error);
      return null;
    }
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    try {
      await this.client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch (error) {
      this.logError('SET', error);
    }
  }

  async increment(key: string): Promise<void> {
    try {
      await this.client.incr(key);
    } catch (error) {
      this.logError('INCR', error);
    }
  }

  onModuleDestroy() {
    this.client.disconnect();
  }

  private logError(command: string, error: unknown) {
    console.error(`Redis ${command} failed:`, (error as Error).message);
  }
}
