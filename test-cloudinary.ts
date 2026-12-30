import { v2 as cloudinary } from 'cloudinary';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

try {
  const result = await cloudinary.uploader.upload(
    'https://res.cloudinary.com/demo/image/upload/sample.jpg',
    {
      upload_preset: process.env.CLOUDINARY_UPLOAD_PRESET,
      resource_type: 'image',
    },
  );

  console.log('Upload successful:', result.public_id);
} catch (error) {
  console.error('Independent upload failed:', error);
}