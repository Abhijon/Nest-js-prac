
import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';

import { InjectModel, InjectConnection } from '@nestjs/mongoose';
import { isValidObjectId } from 'mongoose';

import type {
  Model,
  Connection,
  ClientSession,
  
} from 'mongoose';

import { fileTypeFromBuffer } from 'file-type';

import { Product, ProductDocument } from './schemas/product.schema.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { UpdateProductStatusDto } from './dto/update-product-status.dto.js';
import { CloudinaryService } from '../../config/cloudinary.config.js';

@Injectable()
export class ProductsService {
  constructor(
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,

    private readonly cloudinaryService: CloudinaryService,

    @InjectConnection()
    private readonly connection: Connection,
  ) {}

  // UPDATE PRODUCT BY ID

  async update(
    id: string,
    updateProductDto: UpdateProductDto,
    files: Express.Multer.File[] | undefined,
    userId: string,
  ) {
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Invalid product ID');
    }

    const incomingFiles = files ?? [];

    const allowedMimeTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
    ];

    // Validate actual image contents.
    for (const file of incomingFiles) {
      const detectedType = await fileTypeFromBuffer(file.buffer);

      if (
        !detectedType ||
        !allowedMimeTypes.includes(detectedType.mime)
      ) {
        throw new BadRequestException(
          'Invalid image content. Only JPG, PNG, and WEBP are allowed.',
        );
      }
    }

    const uploadedImageKeys: string[] = [];

    let session: ClientSession | undefined;

    try {
      // Upload replacement images to Cloudinary.
      for (const file of incomingFiles) {
        const publicId = await this.cloudinaryService.uploadImage(
          file.buffer,
        );

        uploadedImageKeys.push(publicId);
      }

      // Start MongoDB transaction.
      session = await this.connection.startSession();

      const transactionResult = await session.withTransaction(
        async (): Promise<{
          product: ProductDocument;
          oldImageKeys: string[];
        }> => {
          const existingProduct = await this.productModel
            .findOne({
              _id: id,
              owner: userId,
            })
            .session(session!)
            .exec();

          if (!existingProduct) {
            throw new NotFoundException('Product not found');
          }

          const updateData: Record<string, unknown> = {
            ...updateProductDto,
          };

          let oldImageKeys: string[] = [];

          // Replace images only if new images are uploaded.
          if (uploadedImageKeys.length > 0) {
            oldImageKeys = [...existingProduct.imageKeys];

            updateData.imageKeys = uploadedImageKeys;
          }

          const product = await this.productModel
            .findOneAndUpdate(
              {
                _id: id,
                owner: userId,
              },
              {
                $set: updateData,
              },
              {
                new: true,
                runValidators: true,
                session,
              },
            )
            .exec();

          if (!product) {
            throw new NotFoundException('Product not found');
          }

          // Return both values from the transaction.
          return {
            product,
            oldImageKeys,
          };
        },
      );

      if (!transactionResult) {
        throw new InternalServerErrorException(
          'Product update transaction failed',
        );
      }

      // Transaction has committed successfully.
      // Delete old Cloudinary images only after commit.
      if (transactionResult.oldImageKeys.length > 0) {
        const deletionResults = await Promise.allSettled(
          transactionResult.oldImageKeys.map((key) =>
            this.cloudinaryService.deleteImage(key),
          ),
        );

        const failedDeletions = deletionResults.filter(
          (result) => result.status === 'rejected',
        );

        if (failedDeletions.length > 0) {
          console.error(
            'Some old Cloudinary images could not be deleted:',
            failedDeletions,
          );
        }
      }

      const { imageKeys, ...productData } =
        transactionResult.product.toObject();

      return {
        message: 'Product updated successfully',
        data: {
          ...productData,
          images: imageKeys.map((key) =>
            this.cloudinaryService.getImageUrl(key),
          ),
        },
      };
    } catch (error) {
      // The transaction did not complete successfully.
      // Remove newly uploaded images to avoid orphaned assets.
      await Promise.allSettled(
        uploadedImageKeys.map((key) =>
          this.cloudinaryService.deleteImage(key),
        ),
      );

      if (
        error instanceof BadRequestException ||
        error instanceof NotFoundException ||
        error instanceof InternalServerErrorException
      ) {
        throw error;
      }

      console.error('Update product failed:', error);

      throw new InternalServerErrorException(
        'Failed to update product',
      );
    } finally {
      await session?.endSession();
    }
  }

  // UPDATE PRODUCT STATUS

  async updateStatus(
    id: string,
    updateProductStatusDto: UpdateProductStatusDto,
    userId: string,
  ) {
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Invalid product ID');
    }

    const product = await this.productModel
      .findOneAndUpdate(
        {
          _id: id,
          owner: userId,
        },
        {
          $set: {
            isActive: updateProductStatusDto.isActive,
          },
        },
        {
          new: true,
          runValidators: true,
        },
      )
      .exec();

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return {
      message: `Product ${product.isActive ? 'activated' : 'deactivated'} successfully`,
      data: {
        id: product._id,
        isActive: product.isActive,
      },
    };
  }

  // PERMANENTLY DELETE PRODUCT

  async remove(id: string, userId: string) {
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Invalid product ID');
    }

    const product = await this.productModel
      .findOne({
        _id: id,
        owner: userId,
      })
      .exec();

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    // Delete associated Cloudinary images first.
    await Promise.all(
      product.imageKeys.map((key) =>
        this.cloudinaryService.deleteImage(key),
      ),
    );

    // Permanently delete the MongoDB document.
    await this.productModel
      .deleteOne({ _id: product._id })
      .exec();

    return {
      message: 'Product permanently deleted successfully',
    };
  }

  // GET ALL ACTIVE PRODUCTS WITH PAGINATION

  async findAll(page?: string, limit?: string) {
    const currentPage = page === undefined ? 1 : Number(page);
    const pageLimit = limit === undefined ? 10 : Number(limit);

    if (
      !Number.isInteger(currentPage) ||
      currentPage < 1 ||
      !Number.isInteger(pageLimit) ||
      pageLimit < 1 ||
      pageLimit > 100
    ) {
      throw new BadRequestException(
        'Page must be a positive integer and limit must be between 1 and 100',
      );
    }

    const skip = (currentPage - 1) * pageLimit;

    const filter = {
      isActive: true,
    };

    const [products, totalItems] = await Promise.all([
      this.productModel
        .find(filter)
        .skip(skip)
        .limit(pageLimit)
        .exec(),

      this.productModel
        .countDocuments(filter)
        .exec(),
    ]);

    const totalPages = Math.ceil(totalItems / pageLimit);

    return {
      message: 'Products retrieved successfully',

      data: products.map((product) => {
        const { imageKeys, ...productData } = product.toObject();

        return {
          ...productData,
          images: imageKeys.map((key) =>
            this.cloudinaryService.getImageUrl(key),
          ),
        };
      }),

      pagination: {
        currentPage,
        limit: pageLimit,
        totalItems,
        totalPages,
        hasNextPage: currentPage < totalPages,
        hasPreviousPage: currentPage > 1 && totalItems > 0,
      },
    };
  }

  // GET PRODUCT BY ID

  async findOne(id: string) {
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Invalid product ID');
    }

    const product = await this.productModel
      .findOne({
        _id: id,
        isActive: true,
      })
      .exec();

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const { imageKeys, ...productData } = product.toObject();

    return {
      ...productData,
      images: imageKeys.map((key) =>
        this.cloudinaryService.getImageUrl(key),
      ),
    };
  }

  // CREATE PRODUCT

  async create(
    createProductDto: CreateProductDto,
    files: Express.Multer.File[],
    userId: string,
  ) {
    if (!files?.length) {
      throw new BadRequestException(
        'At least one product image is required',
      );
    }

    const allowedMimeTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
    ];

    // Validate actual file contents.
    for (const file of files) {
      const detectedType = await fileTypeFromBuffer(file.buffer);

      if (
        !detectedType ||
        !allowedMimeTypes.includes(detectedType.mime)
      ) {
        throw new BadRequestException(
          'Invalid image content. Only JPG, PNG, and WEBP are allowed.',
        );
      }
    }

    const uploadedImageKeys: string[] = [];

    try {
      // Upload images to Cloudinary.
      for (const file of files) {
        const publicId = await this.cloudinaryService.uploadImage(
          file.buffer,
        );

        uploadedImageKeys.push(publicId);
      }

      // Save product details and image keys in MongoDB.
      const product = await this.productModel.create({
        ...createProductDto,
        imageKeys: uploadedImageKeys,
        owner: userId,
      });

      return {
        message: 'Product created successfully',
        data: product,
      };
    } catch (error) {
      console.error('Create product failed:', error);

      // Clean up uploaded images if product creation fails.
      await Promise.allSettled(
        uploadedImageKeys.map((key) =>
          this.cloudinaryService.deleteImage(key),
        ),
      );

      throw new InternalServerErrorException(
        'Failed to create product',
      );
    }
  }
}
