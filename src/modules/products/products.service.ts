
import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';

import { InjectModel, InjectConnection } from '@nestjs/mongoose';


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
import { RedisService } from '../../config/redis.config.js';
import {
  getPagination,
  getPaginationMetadata,
} from '../../common/utils/pagination.util.js';

const PRODUCTS_CACHE_TTL_SECONDS = 300;
const PRODUCTS_VERSION_KEY = 'products:version';

@Injectable()
export class ProductsService {
  constructor(
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,

    private readonly cloudinaryService: CloudinaryService,

    @InjectConnection()
    private readonly connection: Connection,

    private readonly redisService: RedisService,
  ) { }

  // UPDATE PRODUCT BY ID

  async update(
    id: string,
    updateProductDto: UpdateProductDto,
    files: Express.Multer.File[] | undefined,
    userId: string,
  ) {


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

      await this.clearProductsCache();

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

      return {
        message: 'Product updated successfully',
        data: transactionResult.product,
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

    await this.clearProductsCache();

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
  // Delete the MongoDB document first, only if this user owns it.
  const product = await this.productModel
    .findOneAndDelete({
      _id: id,
      owner: userId,
    })
    .exec();

  if (!product) {
    throw new NotFoundException('Product not found');
  }

  await this.clearProductsCache();

  // Then delete the associated Cloudinary images.
  const deletionResults = await Promise.allSettled(
    product.imageKeys.map((key) =>
      this.cloudinaryService.deleteImage(key),
    ),
  );

  const failedDeletions = deletionResults.filter(
    (result) => result.status === 'rejected',
  );

  if (failedDeletions.length > 0) {
    console.error(
      'Some Cloudinary images could not be deleted:',
      failedDeletions,
    );
  }

  return {
    message: 'Product permanently deleted successfully',
  };
}

  // GET ALL ACTIVE PRODUCTS WITH PAGINATION

  async findAll(page?: string, limit?: string) {
    const pagination = getPagination({ page, limit });

    // Return the saved response if this page is already in Redis.
    const cacheKey = await this.getProductsCacheKey(
      pagination.page,
      pagination.limit,
    );

    const cachedResponse =
      await this.redisService.get<Record<string, unknown>>(cacheKey);

    if (cachedResponse) {
      console.log('[Cache] HIT', cacheKey);
      return cachedResponse;
    }

    console.log('[Cache] MISS', cacheKey);

    const filter = { isActive: true };

    const [products, totalItems] = await Promise.all([
      this.productModel
        .find(filter)
        .sort({ _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .exec(),

      this.productModel.countDocuments(filter).exec(),
    ]);

    const response = {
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

      pagination: getPaginationMetadata(
        pagination.page,
        pagination.limit,
        totalItems,
      ),
    };

    await this.redisService.set(
      cacheKey,
      response,
      PRODUCTS_CACHE_TTL_SECONDS,
    );

    return response;
  }

  // GET PRODUCT BY ID

  async findOne(id: string) {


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

      await this.clearProductsCache();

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

  // HELPERS

  // The version is part of the key, so changing it skips every old page.
  private async getProductsCacheKey(page: number, limit: number) {
    const version =
      (await this.redisService.get<number>(PRODUCTS_VERSION_KEY)) ?? 0;

    return `products:v${version}:page=${page}:limit=${limit}`;
  }

  // Old pages are never read again and expire by themselves.
  private async clearProductsCache() {
    await this.redisService.increment(PRODUCTS_VERSION_KEY);
  }
}
