// multer-exception.filter.ts
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  PayloadTooLargeException,
} from '@nestjs/common';
import { Response } from 'express';

@Catch(PayloadTooLargeException)
export class MulterExceptionFilter implements ExceptionFilter {
  catch(exception: PayloadTooLargeException, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();

    const message =
      exception.message === 'File too large'
        ? 'File size is too large. Maximum allowed size is 7 MB per image.'
        : exception.message;

    response.status(413).json({
      statusCode: 413,
      message,
      error: 'Payload Too Large',
    });
  }
}