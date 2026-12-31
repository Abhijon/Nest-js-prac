
import { NestFactory } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';

import { AppModule } from '../src/app.module.js';
import {
  Product,
  ProductDocument,
} from '../src/modules/products/schemas/product.schema.js';

const products = [
  ['Wireless Headphones', 'Premium wireless headphones with clear sound.', 2499, 'Electronics', 'SoundMax', 35],
  ['Bluetooth Speaker', 'Portable Bluetooth speaker with deep bass.', 1799, 'Electronics', 'JBL', 42],
  ['Smart Watch', 'Smart watch with fitness tracking.', 3299, 'Electronics', 'TechFit', 20],
  ['Mechanical Keyboard', 'Mechanical keyboard with tactile switches.', 2899, 'Electronics', 'KeyPro', 18],
  ['Gaming Mouse', 'Ergonomic gaming mouse with adjustable DPI.', 1299, 'Electronics', 'GameTech', 50],
  ['USB-C Hub', 'Multiport USB-C hub for laptops.', 999, 'Electronics', 'ConnectX', 60],
  ['Laptop Stand', 'Adjustable aluminium laptop stand.', 1499, 'Accessories', 'DeskPro', 25],
  ['Running Shoes', 'Lightweight running shoes for daily training.', 2199, 'Footwear', 'RunFlex', 30],
  ['Casual Sneakers', 'Comfortable everyday sneakers.', 1899, 'Footwear', 'UrbanStep', 40],
  ['Leather Wallet', 'Compact genuine leather wallet.', 799, 'Accessories', 'LeatherCraft', 45],
  ['Travel Backpack', 'Spacious backpack for travel and work.', 1599, 'Accessories', 'CarryOn', 32],
  ['Cotton T-Shirt', 'Regular fit cotton t-shirt.', 499, 'Clothing', 'BasicWear', 100],
  ['Denim Jacket', 'Classic blue denim jacket.', 2499, 'Clothing', 'UrbanStyle', 15],
  ['Formal Shirt', 'Slim fit formal shirt.', 1199, 'Clothing', 'OfficeWear', 28],
  ['Wrist Watch', 'Minimal analogue wrist watch.', 1999, 'Accessories', 'TimeCraft', 22],
  ['Sunglasses', 'UV-protected stylish sunglasses.', 899, 'Accessories', 'SunGuard', 38],
  ['Coffee Maker', 'Compact coffee maker for home use.', 3499, 'Home Appliances', 'BrewMaster', 12],
  ['Electric Kettle', 'Stainless steel electric kettle.', 1299, 'Home Appliances', 'HomeTech', 24],
  ['Desk Lamp', 'LED desk lamp with adjustable brightness.', 699, 'Home Decor', 'BrightSpace', 55],
  ['Water Bottle', 'Reusable insulated water bottle.', 599, 'Lifestyle', 'HydroLife', 70],
  ['Yoga Mat', 'Non-slip yoga mat for workouts.', 899, 'Fitness', 'FitZone', 40],
  ['Dumbbell Set', 'Compact dumbbell set for home workouts.', 1799, 'Fitness', 'PowerFit', 16],
  ['Football', 'Durable football for outdoor games.', 799, 'Sports', 'PlayPro', 35],
  ['Cricket Bat', 'Professional-style cricket bat.', 2299, 'Sports', 'SportsEdge', 14],
  ['Table Fan', 'Compact high-speed table fan.', 1599, 'Home Appliances', 'CoolAir', 20],
  ['Wireless Mouse', 'Wireless mouse with ergonomic design.', 699, 'Electronics', 'ClickPro', 65],
  ['Phone Case', 'Protective smartphone case.', 399, 'Accessories', 'CaseMate', 80],
  ['Sofa Cushion', 'Soft decorative cushion for living rooms.', 499, 'Home Decor', 'CozyHome', 45],
  ['Wall Clock', 'Modern wall clock for home interiors.', 999, 'Home Decor', 'TimeDecor', 18],
  ['Air Fryer', 'Digital air fryer for healthier cooking.', 5499, 'Home Appliances', 'KitchenPro', 10],
] as const;

// Unsplash image URLs used only for testing.
const images = [
  'photo-1505740420928-5e560c06d30e',
  'photo-1608043152269-423dbba4e7e1',
  'photo-1523275335684-37898b6baf30',
  'photo-1587829741301-dc798b83add3',
  'photo-1527864550417-7fd91fc51a46',
  'photo-1625842268584-8f3296236761',
  'photo-1527864550417-7fd91fc51a46',
  'photo-1542291026-7eec264c27ff',
  'photo-1495555961986-6d4c1ecb7be3',
  'photo-1627123424574-724758594e93',
  'photo-1553062407-98eeb64c6a62',
  'photo-1521572163474-6864f9cf17ab',
  'photo-1551028719-00167b16eac5',
  'photo-1596755094514-f87e34085b2c',
  'photo-1524805444758-089113d48a6d',
  'photo-1511499767150-a48a237f0083',
  'photo-1517668808822-9ebb02f2a0e6',
  'photo-1570541339631-9c5f9a1f4c5d',
  'photo-1507473885765-e6ed057f782c',
  'photo-1602143407151-7111542de6e8',
  'photo-1544367567-0f2fcb009e0b',
  'photo-1583454110551-21f2fa2afe61',
  'photo-1574629810360-7efbbe195018',
  'photo-1531415074968-036ba1b575da',
  'photo-1507473885765-e6ed057f782c',
  'photo-1527814050087-3793815479db',
  'photo-1601593346740-925612772716',
  'photo-1600210492486-724fe5c67fb0',
  'photo-1507643179773-3e975d7ac515',
  'photo-1556911220-e15b29be8c8f',
];

async function seedProducts() {
  const ownerId = process.env.SEED_OWNER_ID;

  if (!ownerId || !isValidObjectId(ownerId)) {
    throw new Error(
      'Please provide a valid SEED_OWNER_ID in your .env file.',
    );
  }

  const app = await NestFactory.createApplicationContext(AppModule);

  try {
    const productModel = app.get<Model<ProductDocument>>(
      getModelToken(Product.name),
    );

    const seedData = products.map((item, index) => ({
      name: item[0],
      description: item[1],
      price: item[2],
      category: item[3],
      brand: item[4],
      stock: item[5],
      imageKeys: [
        `https://images.unsplash.com/${images[index]}?auto=format&fit=crop&w=800&q=80`,
      ],
      owner: ownerId,
      isActive: true,
    }));

    // Remove previous seed records before inserting again.
    await productModel.deleteMany({
      owner: ownerId,
      name: { $in: seedData.map((product) => product.name) },
    });

    await productModel.insertMany(seedData);

    console.log(`Successfully seeded ${seedData.length} products.`);
  } finally {
    await app.close();
  }
}

seedProducts().catch((error) => {
  console.error('Product seeding failed:', error);
  process.exitCode = 1;
});
