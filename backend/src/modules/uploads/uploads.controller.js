import { fileStorage } from '../../services/fileStorage.js';

export async function uploadSingleFile(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file provided.' });
    }
    const category = req.body?.category || req.query?.category || 'misc';
    const prefix   = req.body?.prefix   || req.query?.prefix   || 'file';

    const saved = await Promise.resolve(
      fileStorage.saveFile({
        buffer:       req.file.buffer,
        originalName: req.file.originalname,
        mimeType:     req.file.mimetype,
        category,
        prefix,
      }),
    );
    res.status(201).json({ success: true, data: saved });
  } catch (err) {
    next(err);
  }
}

export async function uploadMultipleFiles(req, res, next) {
  try {
    const files = Array.isArray(req.files) ? req.files : [];
    if (!files.length) {
      return res.status(400).json({ success: false, message: 'No files provided.' });
    }
    const category = req.body?.category || req.query?.category || 'misc';
    const prefix   = req.body?.prefix   || req.query?.prefix   || 'doc';

    const saved = await Promise.all(
      files.map(async (f) => ({
        originalName: f.originalname,
        ...(await Promise.resolve(
          fileStorage.saveFile({
            buffer:       f.buffer,
            originalName: f.originalname,
            mimeType:     f.mimetype,
            category,
            prefix,
          }),
        )),
      })),
    );
    res.status(201).json({ success: true, data: saved });
  } catch (err) {
    next(err);
  }
}
