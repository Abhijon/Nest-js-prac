
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { User } from '../../users/schemas/user.schema.js';

export type ProductDocument = HydratedDocument<Product>;

@Schema({ timestamps: true })
export class Product {
  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ required: true, trim: true })
  description!: string;

  @Prop({ required: true, min: 0 })
  price!: number;

  @Prop({ required: true, trim: true })
  category!: string;

  @Prop({ required: true, trim: true })
  brand!: string;

  @Prop({ default: 0, min: 0 })
  stock!: number;

  @Prop({ type: [String], default: [] })
  imageKeys!: string[];

  @Prop({
    type: Types.ObjectId,
    ref: User.name,
    required: true,
  })
  owner!: Types.ObjectId;

  @Prop({ default: true })
  isActive!: boolean;
}

export const ProductSchema = SchemaFactory.createForClass(Product);
