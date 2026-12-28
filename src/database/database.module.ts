
import { Module, Logger, Global } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { InjectConnection } from '@nestjs/mongoose';
import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import type { Connection } from 'mongoose';

@Injectable()
class DatabaseLogger implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('MongoDB');

  constructor(
    @InjectConnection()
    private readonly connection: Connection,
  ) {}

  onModuleInit() {
    this.connection.on('connected', () => {
      this.logger.log('MongoDB connected successfully!');
    });

    this.connection.on('disconnected', () => {
      this.logger.warn('MongoDB disconnected!');
    });

    this.connection.on('error', (error) => {
      this.logger.error(`MongoDB error: ${error.message}`);
    });

    if (this.connection.readyState === 1) {
      this.logger.log('MongoDB connection is already established.');
    }
  }

  onModuleDestroy() {
    this.connection.removeAllListeners('connected');
    this.connection.removeAllListeners('disconnected');
    this.connection.removeAllListeners('error');
  }
}

@Global()
@Module({
  imports: [
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('MONGODB_URI'),
      }),
    }),
  ],
  providers: [DatabaseLogger],
  exports: [MongooseModule],
})
export class DatabaseModule {}
