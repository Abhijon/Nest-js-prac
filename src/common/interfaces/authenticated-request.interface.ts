import type { Request } from 'express';
import { Role } from '../enums/role.enum.js';

export interface AuthenticatedRequest extends Request {
  user: {
    sub: string;
    email: string;
    role: Role;
  };
}