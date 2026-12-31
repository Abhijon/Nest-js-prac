import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';

import { Address, AddressDocument } from './schemas/address.schema.js';
import { CreateAddressDto } from './dto/create-address.dto.js';
import { UpdateAddressDto } from './dto/update-address.dto.js';

const MAX_ADDRESSES_PER_USER = 10;

@Injectable()
export class AddressesService {
  constructor(
    @InjectModel(Address.name)
    private readonly addressModel: Model<AddressDocument>,
  ) {}

  // ADD ADDRESS

  async create(userId: string, createAddressDto: CreateAddressDto) {
    const totalAddresses = await this.addressModel
      .countDocuments({ user: userId })
      .exec();

    if (totalAddresses >= MAX_ADDRESSES_PER_USER) {
      throw new BadRequestException(
        `You can save up to ${MAX_ADDRESSES_PER_USER} addresses`,
      );
    }

    const address = await this.addressModel.create({
      ...createAddressDto,
      user: userId,
    });

    return {
      message: 'Address added successfully',
      data: address,
    };
  }

  // GET MY ADDRESSES

  async findAll(userId: string) {
    const addresses = await this.addressModel
      .find({ user: userId })
      .sort({ _id: -1 })
      .exec();

    return {
      message: 'Addresses retrieved successfully',
      data: addresses,
    };
  }

  // UPDATE MY ADDRESS

  async update(
    userId: string,
    addressId: string,
    updateAddressDto: UpdateAddressDto,
  ) {
    const address = await this.addressModel
      .findOneAndUpdate(
        { _id: addressId, user: userId },
        { $set: updateAddressDto },
        { returnDocument: 'after', runValidators: true },
      )
      .exec();

    if (!address) {
      throw new NotFoundException('Address not found');
    }

    return {
      message: 'Address updated successfully',
      data: address,
    };
  }

  // DELETE MY ADDRESS

  async remove(userId: string, addressId: string) {
    const address = await this.addressModel
      .findOneAndDelete({ _id: addressId, user: userId })
      .exec();

    if (!address) {
      throw new NotFoundException('Address not found');
    }

    return {
      message: 'Address deleted successfully',
    };
  }
}