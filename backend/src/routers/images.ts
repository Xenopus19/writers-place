import { Router } from 'express';
import { ImageUploadSchema } from '../schemas/imageUploadSchema.js';
import { createImageUpload } from '../services/images.js';

const imagesRouter = Router();

imagesRouter.post('/', async (req, res, next) => {
  const parsed = ImageUploadSchema.safeParse(req.body);
  if (!parsed.success) {
    next(parsed.error);
    return;
  }

  try {
    const data = await createImageUpload(parsed.data);
    res.status(201).json({ ...data });
  } catch (error) {
    next(error);
  }
});

export default imagesRouter;
