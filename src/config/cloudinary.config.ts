
import {
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';

@Injectable()
export class CloudinaryService {
  private readonly uploadPreset: string;

  constructor(private readonly configService: ConfigService) {
    const cloudName = this.configService.get<string>(
      'CLOUDINARY_CLOUD_NAME',
    );

    const apiKey = this.configService.get<string>(
      'CLOUDINARY_API_KEY',
    );

    const apiSecret = this.configService.get<string>(
      'CLOUDINARY_API_SECRET',
    );

    this.uploadPreset =
      this.configService.get<string>('CLOUDINARY_UPLOAD_PRESET') ?? '';

    if (!cloudName || !apiKey || !apiSecret || !this.uploadPreset) {
      throw new Error('Cloudinary environment variables are missing');
    }

    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
  }

  uploadImage(buffer: Buffer): Promise<string> {
    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          upload_preset: this.uploadPreset,
          folder: 'products',
          resource_type: 'image',
        },
        (error, result) => {
          if (error) {
            console.error('Cloudinary upload error:', error);
            return reject(error);
          }

          if (!result) {
            return reject(
              new Error('Cloudinary returned no result'),
            );
          }

          resolve(result.public_id);
        },
      );

      uploadStream.end(buffer);
    });
  }

  getImageUrl(publicId: string): string {
    return cloudinary.url(publicId, {
      secure: true,
      resource_type: 'image',
    });
  }

  async deleteImage(publicId: string): Promise<void> {
    const result = await cloudinary.uploader.destroy(publicId, {
      resource_type: 'image',
    });

    if (result.result !== 'ok' && result.result !== 'not found') {
      throw new InternalServerErrorException(
        `Failed to delete Cloudinary image: ${publicId}`,
      );
    }
  }
}
