
import {
  Body,
  Controller,
  Post,
  UploadedFiles,
  UseInterceptors,
  Req,
  Get,
  Param,
  Patch,
  Put,
  Delete,
  UseFilters,
  Query,
} from '@nestjs/common';
import { ProductIdPipe } from '../../common/pipes/product-id.pipe.js';
import type { AuthenticatedRequest } from '../../common/interfaces/authenticated-request.interface.js';
import { FilesInterceptor } from '@nestjs/platform-express';

import {
  ApiTags,
  ApiOperation,
  ApiConsumes,
  ApiBody,
  ApiCreatedResponse,
  ApiBadRequestResponse,
  ApiInternalServerErrorResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiNotFoundResponse,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';

import { ProductsService } from './products.service.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { multerOptions } from '../../common/middleware/multer.middleware.js';

import { UpdateProductDto } from './dto/update-product.dto.js';
import { UpdateProductStatusDto } from './dto/update-product-status.dto.js';
import { UseGuards } from '@nestjs/common';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { Role } from '../../common/enums/role.enum.js';
import { MulterExceptionFilter } from '../../common/filters/multer-exception.filter.js';

@ApiTags('Products')
@Controller('products')
export class ProductsController {
  constructor(
    private readonly productsService: ProductsService,
  ) {}

// PATCH PRODUCT BY ID

@Patch(':id')
@UseFilters(MulterExceptionFilter)
@UseInterceptors(
  FilesInterceptor('images', undefined, multerOptions),
)
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
@ApiOperation({
  summary: 'Update product details',
  description:
    'Partially updates product details. New images, if provided, replace all existing product images.',
})
@ApiConsumes('multipart/form-data')
@ApiParam({
  name: 'id',
  description: 'MongoDB ObjectId of the product.',
  example: '6952a123456789abcdef1234',
})
@ApiBody({
  description:
    'Product fields and optional replacement images. Each image must be JPG, JPEG, PNG, or WEBP and must not exceed 7 MB.',
  schema: {
    type: 'object',
    properties: {
      name: { type: 'string', example: 'iPhone 17' },
      description: {
        type: 'string',
        example: 'Latest Apple smartphone',
      },
      price: { type: 'number', example: 79999 },
      category: { type: 'string', example: 'Electronics' },
      brand: { type: 'string', example: 'Apple' },
      stock: { type: 'number', example: 10 },
      images: {
        type: 'array',
        items: { type: 'string', format: 'binary' },
      },
    },
  },
})
@ApiOkResponse({ description: 'Product updated successfully.' })
@ApiBadRequestResponse({
  description: 'Invalid product ID, product data, or image format.',
})
@ApiNotFoundResponse({ description: 'Product not found.' })
@ApiInternalServerErrorResponse({
  description: 'Internal server error.',
})
update(
  @Param('id', ProductIdPipe) id: string,
  @Body() updateProductDto: UpdateProductDto,
  @UploadedFiles() files: Express.Multer.File[],
  @Req() req: AuthenticatedRequest,
) {
  return this.productsService.update(
    id,
    updateProductDto,
    files,
    req.user.sub,
  );
}
 // GET ALL PRODUCTS WITH PAGINATION

@Get()
@ApiOperation({
  summary: 'Get all products',
  description:
    'Retrieves active products with pagination and Cloudinary image URLs.',
})
@ApiQuery({
  name: 'page',
  required: false,
  type: Number,
  example: 1,
  description: 'Page number (default: 1).',
})
@ApiQuery({
  name: 'limit',
  required: false,
  type: Number,
  example: 10,
  description: 'Number of products per page (default: 10, maximum: 100).',
})
@ApiOkResponse({
  description: 'Products retrieved successfully.',
})
@ApiBadRequestResponse({
  description: 'Invalid pagination parameters.',
})
@ApiInternalServerErrorResponse({
  description: 'Internal server error.',
})
findAll(
  @Query('page') page?: string,
  @Query('limit') limit?: string,
) {
  return this.productsService.findAll(page, limit);
}


//SOFT DELETE PRODUCT BY ID(ISACTIVE:FALSE)

@Put(':id')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
@ApiOperation({
  summary: 'Activate or deactivate product',
  description: 'Updates the isActive status of a product. Only the product owner can change its status.',
})
@ApiParam({
  name: 'id',
  description: 'MongoDB ObjectId of the product.',
  example: '6952a123456789abcdef1234',
})
@ApiOkResponse({ description: 'Product status updated successfully.' })
@ApiBadRequestResponse({ description: 'Invalid product ID or status.' })
@ApiNotFoundResponse({ description: 'Product not found.' })
@ApiInternalServerErrorResponse({ description: 'Internal server error.' })
updateStatus(
  @Param('id', ProductIdPipe) id: string,
  @Body() updateProductStatusDto: UpdateProductStatusDto,
  @Req() req: AuthenticatedRequest,
) {
  return this.productsService.updateStatus(
    id,
    updateProductStatusDto,
    req.user.sub,
  );
}

  // GET PRODUCT BY ID
  @Get(':id')
  @ApiOperation({
    summary: 'Get product by ID',
    description:
      'Retrieves a single active product using its MongoDB ObjectId, including Cloudinary image URLs.',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB ObjectId of the product.',
    example: '6952a123456789abcdef1234',
  })
  @ApiOkResponse({
    description: 'Product retrieved successfully.',
  })
  @ApiBadRequestResponse({
    description: 'Invalid MongoDB ObjectId.',
  })
  @ApiNotFoundResponse({
    description: 'Product not found.',
  })
  @ApiInternalServerErrorResponse({
    description: 'Internal server error.',
  })
  findOne(@Param('id', ProductIdPipe) id: string) {
    return this.productsService.findOne(id);
  }

  // CREATE PRODUCT
  @Post()
  @UseFilters(MulterExceptionFilter)
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Create a new product',
    description:
      'Creates a new product with multiple images. Images are uploaded to Cloudinary, and only their public IDs are stored in MongoDB.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description:
      'Product details along with up to 5 product images. Each image must be JPG, JPEG, PNG, or WEBP and must not exceed 7 MB.',
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string', example: 'iPhone 17' },
        description: { type: 'string', example: 'Latest Apple smartphone' },
        price: { type: 'number', example: 79999 },
        category: { type: 'string', example: 'Electronics' },
        brand: { type: 'string', example: 'Apple' },
        stock: { type: 'number', example: 10 },
        images: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
        },
      },
      required: [
        'name',
        'description',
        'price',
        'category',
        'brand',
        'images',
      ],
    },
  })
  @ApiCreatedResponse({
    description: 'Product created successfully',
    schema: {
      example: {
        message: 'Product created successfully',
        data: {
          _id: '677123456789abcdef123456',
          name: 'iPhone 17',
          description: 'Latest Apple smartphone',
          price: 79999,
          category: 'Electronics',
          brand: 'Apple',
          stock: 10,
          imageKeys: ['products/abc123', 'products/xyz456'],
          owner: '677123456789abcdef123456',
          isActive: true,
          createdAt: '2026-12-29T10:30:00.000Z',
          updatedAt: '2026-12-29T10:30:00.000Z',
        },
      },
    },
  })
  @ApiBadRequestResponse({
    description:
      'Invalid product data, missing images, unsupported image format, or file size/count limit exceeded.',
  })
  @ApiInternalServerErrorResponse({
    description: 'Failed to upload images or create product',
  })
  @UseInterceptors(
    FilesInterceptor('images', undefined, multerOptions),
  )
  create(
    @Body() createProductDto: CreateProductDto,
    @UploadedFiles() files: Express.Multer.File[],
    @Req() req: AuthenticatedRequest,
  ) {
    return this.productsService.create(
      createProductDto,
      files,
      req.user.sub,
    );
  }

// DELETE PRODUCT BY ID(PERMANENT DELETE)
  @Delete(':id')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
@ApiOperation({
  summary: 'Permanently delete product',
  description: 'Permanently deletes the product from MongoDB and removes its associated Cloudinary images. Only the product owner can delete it.',
})
@ApiParam({
  name: 'id',
  description: 'MongoDB ObjectId of the product.',
  example: '6952a123456789abcdef1234',
})
@ApiOkResponse({ description: 'Product permanently deleted successfully.' })
@ApiBadRequestResponse({ description: 'Invalid product ID.' })
@ApiNotFoundResponse({ description: 'Product not found.' })
@ApiInternalServerErrorResponse({ description: 'Failed to delete product or associated images.' })
remove(
  @Param('id',ProductIdPipe) id: string,
  @Req() req: AuthenticatedRequest,
) {
  return this.productsService.remove(id, req.user.sub);
}
}
