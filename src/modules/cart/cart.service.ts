import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';

import { Cart, CartDocument } from './schemas/cart.schema.js';
import {
  Product,
  ProductDocument,
} from '../products/schemas/product.schema.js';
import { AddCartItemDto } from './dto/add-cart-item.dto.js';
import { UpdateCartItemDto } from './dto/update-cart-item.dto.js';
import { CloudinaryService } from '../../config/cloudinary.config.js';

@Injectable()
export class CartService {
  constructor(
    @InjectModel(Cart.name)
    private readonly cartModel: Model<CartDocument>,

    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,

    private readonly cloudinaryService: CloudinaryService,
  ) {}

  // ADD PRODUCT TO CART

  async addItem(userId: string, addCartItemDto: AddCartItemDto) {
    const { productId, quantity } = addCartItemDto;

    const product = await this.findActiveProduct(productId);

    // Include the quantity that is already in the cart.
    const cart = await this.cartModel.findOne({ user: userId }).exec();

    const existingItem = cart?.items.find(
      (item) => item.product.toString() === productId,
    );

    this.checkStock(product, (existingItem?.quantity ?? 0) + quantity);

    // Product already in cart: increase its quantity.
    const result = await this.cartModel
      .updateOne(
        { user: userId, 'items.product': productId },
        { $inc: { 'items.$.quantity': quantity } },
      )
      .exec();

    // Product not in cart: add it, creating the cart if needed.
    if (result.matchedCount === 0) {
      try {
        await this.cartModel
          .updateOne(
            { user: userId, 'items.product': { $ne: productId } },
            { $push: { items: { product: productId, quantity } } },
            { upsert: true },
          )
          .exec();
      } catch (error) {
        // Another request changed this cart at the same moment.
        if ((error as { code?: number }).code === 11000) {
          throw new ConflictException(
            'Cart was just updated. Please try again.',
          );
        }

        throw error;
      }
    }

    return {
      message: 'Product added to cart successfully',
      data: await this.buildCart(userId),
    };
  }

  // GET CART

  async getCart(userId: string) {
    return {
      message: 'Cart retrieved successfully',
      data: await this.buildCart(userId),
    };
  }

  // UPDATE ITEM QUANTITY

  async updateItem(
    userId: string,
    productId: string,
    updateCartItemDto: UpdateCartItemDto,
  ) {
    const { quantity } = updateCartItemDto;

    const product = await this.findActiveProduct(productId);

    this.checkStock(product, quantity);

    const result = await this.cartModel
      .updateOne(
        { user: userId, 'items.product': productId },
        { $set: { 'items.$.quantity': quantity } },
      )
      .exec();

    if (result.matchedCount === 0) {
      throw new NotFoundException('Product not found in cart');
    }

    return {
      message: 'Cart updated successfully',
      data: await this.buildCart(userId),
    };
  }

  // REMOVE ONE ITEM

  async removeItem(userId: string, productId: string) {
    const result = await this.cartModel
      .updateOne(
        { user: userId, 'items.product': productId },
        { $pull: { items: { product: productId } } },
      )
      .exec();

    if (result.matchedCount === 0) {
      throw new NotFoundException('Product not found in cart');
    }

    return {
      message: 'Product removed from cart successfully',
      data: await this.buildCart(userId),
    };
  }

  // EMPTY CART

  async clearCart(userId: string) {
    await this.cartModel
      .updateOne({ user: userId }, { $set: { items: [] } })
      .exec();

    return {
      message: 'Cart cleared successfully',
    };
  }

  // HELPERS

  private async findActiveProduct(productId: string) {
    const product = await this.productModel
      .findOne({ _id: productId, isActive: true })
      .exec();

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return product;
  }

  private checkStock(product: ProductDocument, quantity: number) {
    if (quantity > product.stock) {
      throw new BadRequestException(
        `Only ${product.stock} item(s) available in stock`,
      );
    }
  }

  // Build the cart using the latest product details and prices.
  private async buildCart(userId: string) {
    const cart = await this.cartModel.findOne({ user: userId }).exec();
    const cartItems = cart?.items ?? [];

    const products = await this.productModel
      .find({ _id: { $in: cartItems.map((item) => item.product) } })
      .exec();

    const productsById = new Map(
      products.map((product) => [product._id.toString(), product]),
    );

    const items = cartItems.map((item) => {
      const productId = item.product.toString();
      const product = productsById.get(productId);

      // The product was permanently deleted after being added.
      if (!product) {
        return {
          productId,
          quantity: item.quantity,
          isAvailable: false,
        };
      }

      const firstImageKey = product.imageKeys[0];

      return {
        productId,
        name: product.name,
        price: product.price,
        image: firstImageKey
          ? this.cloudinaryService.getImageUrl(firstImageKey)
          : null,
        quantity: item.quantity,
        subtotal: this.roundPrice(product.price * item.quantity),
        isAvailable: product.isActive && product.stock >= item.quantity,
      };
    });

    // Unavailable items are shown but not charged.
    const totalAmount = items.reduce(
      (total, item) =>
        item.isAvailable ? total + (item.subtotal ?? 0) : total,
      0,
    );

    return {
      items,
      totalAmount: this.roundPrice(totalAmount),
    };
  }

  private roundPrice(amount: number) {
    return Math.round(amount * 100) / 100;
  }
}