import {
  Body,
  Controller,
  Post,
  Get,
  Req,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';

import {
  ApiTags,
  ApiOperation,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';

import type { Request } from 'express';
import { UseGuards } from '@nestjs/common';

import { RolesGuard } from '../../common/guards/roles.guard.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { Role } from '../../common/enums/role.enum.js';
import { AuthService } from './auth.service.js';
import { SignupDto } from './dto/signup.dto.js';
import { VerifyOtpDto } from './dto/verify-otp.dto.js';
import { LoginDto } from './dto/login.dto.js';

interface AuthenticatedRequest extends Request {
  user: {
    sub: string;
    email: string;
  };
}

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
  ) {}


  // ADMIN SIGNUP
@Post('admin/signup')
@ApiOperation({
  summary: 'Register a new admin',
  description: 'Creates an admin account without OTP verification. Only existing admins can register new admins.',
})
@ApiCreatedResponse({
  description: 'Admin registered successfully',
})
@ApiUnauthorizedResponse({
  description: 'Missing, invalid or expired JWT token',
})
@ApiForbiddenResponse({
  description: 'Only admins can register new admins',
})
signupAdmin(@Body() signupDto: SignupDto) {
  return this.authService.signupAdmin(signupDto);
}

// ADMIN LOGIN
@Post('admin/login')
@HttpCode(HttpStatus.OK)
@ApiOperation({
  summary: 'Admin login',
  description: 'Authenticates an admin and generates a JWT access token without OTP verification.',
})
@ApiOkResponse({
  description: 'Admin login successful',
})
@ApiUnauthorizedResponse({
  description: 'Invalid admin credentials',
})
loginAdmin(@Body() loginDto: LoginDto) {
  return this.authService.loginAdmin(loginDto);
}
  // SIGNUP
  @Post('signup')
  @ApiOperation({
    summary: 'Register a new user',
    description:
      'Creates a new user account. The account remains unverified until OTP verification.',
  })
  @ApiCreatedResponse({
    description: 'User registered successfully',
    schema: {
      example: {
        message: 'Signup successful. Please verify your OTP.',
        user: {
          id: '677123456789abcdef123456',
          name: 'John Doe',
          email: 'john@example.com',
          isVerified: false,
        },
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'Invalid request data',
    schema: {
      example: {
        message: [
          'name must be longer than or equal to 2 characters',
          'email must be an email',
          'password must be longer than or equal to 8 characters',
        ],
        error: 'Bad Request',
        statusCode: 400,
      },
    },
  })
  @ApiConflictResponse({
    description: 'Email is already registered',
    schema: {
      example: {
        message: 'Email is already registered',
        error: 'Conflict',
        statusCode: 409,
      },
    },
  })
  signup(@Body() signupDto: SignupDto) {
    return this.authService.signup(signupDto);
  }

  // VERIFY OTP
  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify user account using OTP',
    description:
      'Verifies the user account using the OTP associated with the registered email.',
  })
  @ApiOkResponse({
    description: 'Account verified successfully',
    schema: {
      example: {
        message: 'Account verified successfully',
        user: {
          id: '677123456789abcdef123456',
          name: 'John Doe',
          email: 'john@example.com',
          isVerified: true,
        },
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'Invalid request data',
    schema: {
      example: {
        message: [
          'otp must be longer than or equal to 6 characters',
        ],
        error: 'Bad Request',
        statusCode: 400,
      },
    },
  })
  @ApiUnauthorizedResponse({
    description: 'User not found or invalid OTP',
    schema: {
      example: {
        message: 'Invalid OTP',
        error: 'Unauthorized',
        statusCode: 401,
      },
    },
  })
  @ApiConflictResponse({
    description: 'Account is already verified',
    schema: {
      example: {
        message: 'Account is already verified',
        error: 'Conflict',
        statusCode: 409,
      },
    },
  })
  verifyOtp(@Body() verifyOtpDto: VerifyOtpDto) {
    return this.authService.verifyOtp(verifyOtpDto);
  }

  // LOGIN
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Login and generate JWT access token',
    description:
      'Authenticates a verified user and generates a JWT access token valid for 7 days.',
  })
  @ApiOkResponse({
    description: 'Login successful',
    schema: {
      example: {
        message: 'Login successful',
        accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
        tokenType: 'Bearer',
        expiresIn: '7d',
        user: {
          id: '677123456789abcdef123456',
          name: 'John Doe',
          email: 'john@example.com',
          isVerified: true,
        },
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'Invalid request data',
    schema: {
      example: {
        message: [
          'email must be an email',
          'password must be longer than or equal to 8 characters',
        ],
        error: 'Bad Request',
        statusCode: 400,
      },
    },
  })
  @ApiUnauthorizedResponse({
    description: 'Invalid email or password',
    schema: {
      example: {
        message: 'Invalid email or password',
        error: 'Unauthorized',
        statusCode: 401,
      },
    },
  })
  @ApiForbiddenResponse({
    description: 'Account is not verified',
    schema: {
      example: {
        message: 'Please verify your account before logging in',
        error: 'Forbidden',
        statusCode: 403,
      },
    },
  })
  login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  // GET LOGGED-IN USER
  @Get('me')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get logged-in user profile',
    description:
      'Returns the profile of the authenticated user using the JWT token.',
  })
  @ApiOkResponse({
    description: 'User profile fetched successfully',
    schema: {
      example: {
        message: 'User profile fetched successfully',
        user: {
          id: '677123456789abcdef123456',
          name: 'John Doe',
          email: 'john@example.com',
        },
      },
    },
  })
  @ApiUnauthorizedResponse({
    description: 'Missing, invalid or expired JWT token',
  })
  getMe(@Req() request: AuthenticatedRequest) {
    return this.authService.getMe(request.user.sub);
  }
}
