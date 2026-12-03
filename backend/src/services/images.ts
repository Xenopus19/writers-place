import type { ImageUploadInput } from '../schemas/imageUploadSchema.js';
import { getUploadUrl } from '../util/s3.js';

export const createImageUpload = (input: ImageUploadInput) => {
  const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  return getUploadUrl(safeName, input.fileType);
};
