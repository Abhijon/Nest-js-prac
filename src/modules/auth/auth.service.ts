import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';

import * as bcrypt from 'bcrypt';
import { ConfigService } from '@nestjs/config';
import { Role } from '../../common/enums/role.enum.js';
import { UsersService } from '../users/users.service.js';
import { SignupDto } from './dto/signup.dto.js';
import { VerifyOtpDto } from './dto/verify-otp.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { generateJwt } from '../../common/utils/jwt.util.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly configService: ConfigService,
  ) {}

// ADMIN SIGNUP
async signupAdmin(signupDto: SignupDto) {
  const email = signupDto.email.toLowerCase().trim();

  const existingUser =
    await this.usersService.findByEmail(email);

  if (existingUser) {
    throw new ConflictException('Email is already registered');
  }

  const hashedPassword = await bcrypt.hash(
    signupDto.password,
    12,
  );

  const user = await this.usersService.create({
    name: signupDto.name.trim(),
    email,
    password: hashedPassword,
    isVerified: true,
    role: Role.ADMIN,
  });

  return {
    message: 'Admin registered successfully.',
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      isVerified: user.isVerified,
    },
  };
}

// ADMIN LOGIN
async loginAdmin(loginDto: LoginDto) {
  const email = loginDto.email.toLowerCase().trim();

  const user = await this.usersService.findByEmail(
    email,
    true,
  );

  if (!user || user.role !== Role.ADMIN) {
    throw new UnauthorizedException(
      'Invalid email or password',
    );
  }

  const isPasswordValid = await bcrypt.compare(
    loginDto.password,
    user.password,
  );

  if (!isPasswordValid) {
    throw new UnauthorizedException(
      'Invalid email or password',
    );
  }

  const secret =
    this.configService.getOrThrow<string>('JWT_SECRET');

  const accessToken = generateJwt(
    {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
    },
    secret,
    7 * 24 * 60 * 60,
  );

  return {
    message: 'Admin login successful',
    accessToken,
    tokenType: 'Bearer',
    expiresIn: '7d',
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
}



  // SIGNUP
  async signup(signupDto: SignupDto) {
    const email = signupDto.email.toLowerCase().trim();

    const existingUser =
      await this.usersService.findByEmail(email);

    if (existingUser) {
      throw new ConflictException('Email is already registered');
    }

    const hashedPassword = await bcrypt.hash(
      signupDto.password,
      12,
    );

    const user = await this.usersService.create({
      name: signupDto.name.trim(),
      email,
      password: hashedPassword,
      isVerified: false,
    });

    return {
      message: 'Signup successful. Please verify your OTP.',
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        isVerified: user.isVerified,
      },
    };
  }

  // VERIFY OTP
  async verifyOtp(verifyOtpDto: VerifyOtpDto) {
    const email = verifyOtpDto.email.toLowerCase().trim();

    const user = await this.usersService.findByEmail(email);

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (user.isVerified) {
      throw new ConflictException('Account is already verified');
    }

    const staticOtp =
      this.configService.getOrThrow<string>('STATIC_OTP');

    if (verifyOtpDto.otp !== staticOtp) {
      throw new UnauthorizedException('Invalid OTP');
    }

    await this.usersService.markAsVerified(user._id.toString());

    return {
      message: 'Account verified successfully',
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        isVerified: true,
      },
    };
  }

  // LOGIN
  async login(loginDto: LoginDto) {
    const email = loginDto.email.toLowerCase().trim();

    const user = await this.usersService.findByEmail(
      email,
      true,
    );

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isPasswordValid = await bcrypt.compare(
      loginDto.password,
      user.password,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isVerified) {
      throw new ForbiddenException(
        'Please verify your account before logging in',
      );
    }

    const secret =
      this.configService.getOrThrow<string>('JWT_SECRET');

    const accessToken = generateJwt(
      {
        sub: user._id.toString(),
  email: user.email,
  role: user.role,
      },
      secret,
      7 * 24 * 60 * 60,
    );

    return {
      message: 'Login successful',
      accessToken,
      tokenType: 'Bearer',
      expiresIn: '7d',
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        isVerified: user.isVerified,
      },
    };
  }

  // GET LOGGED-IN USER
  async getMe(userId: string) {
    const user = await this.usersService.findById(userId);

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return {
      message: 'User profile fetched successfully',
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
      },
    };
  }
}
