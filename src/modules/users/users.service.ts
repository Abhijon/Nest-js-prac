import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { User, UserDocument } from './schemas/user.schema.js';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,
  ) {}

  async findByEmail(email: string, includePassword = false) {
    const query = this.userModel.findOne({
      email: email.toLowerCase().trim(),
    });

    if (includePassword) {
      query.select('+password');
    }

    return query.exec();
  }

  async create(userData: Partial<User>) {
    return this.userModel.create(userData);
  }

  async markAsVerified(userId: string) {
    return this.userModel
      .findByIdAndUpdate(
        userId,
        { isVerified: true },
        { new: true },
      )
      .exec();
  }

  // FIND USER BY ID
  async findById(userId: string) {
    return this.userModel
      .findById(userId)
      .select('name email')
      .exec();
  }
}
