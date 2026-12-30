import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import type { Request, Response, NextFunction } from 'express';

import { verifyJwt } from '../utils/jwt.util.js';
import { Role } from '../enums/role.enum.js';

interface AuthenticatedRequest extends Request {
  user?: {
    sub: string;
    email: string;
    role: Role;
  };
}

@Injectable()
export class AuthMiddleware {
  constructor(
    private readonly configService: ConfigService,
  ) {}

  use(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ) {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException(
        'Authorization token is required',
      );
    }

    const token = authHeader.slice(7).trim();

    if (!token) {
      throw new UnauthorizedException(
        'Invalid authorization token',
      );
    }

    try {
      const secret =
        this.configService.getOrThrow<string>('JWT_SECRET');

      const payload = verifyJwt(token, secret);

      if (
        typeof payload.sub !== 'string' ||
        typeof payload.email !== 'string' ||
        !Object.values(Role).includes(payload.role)
      ) {
        throw new Error('Invalid JWT payload');
      }

      req.user = {
        sub: payload.sub,
        email: payload.email,
        role: payload.role,
      };

      next();
    } catch {
      throw new UnauthorizedException(
        'Invalid or expired token',
      );
    }
  }
}