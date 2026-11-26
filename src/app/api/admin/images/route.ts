import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { images } from '@/db/schema';
import { isAuthenticated } from '@/lib/auth';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

// 1 MB raw limit (~1.33 MB base64, safely under D1's 2 MB row limit)
const MAX_IMAGE_SIZE_BYTES = 1024 * 1024;

export async function POST(req: NextRequest) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get('file');

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: 'No image file provided.' },
        { status: 400 }
      );
    }

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        {
          error:
            'Unsupported image format. Allowed formats: JPEG, PNG, WebP, GIF, AVIF.',
        },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > MAX_IMAGE_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'Image must be between 1 byte and 1 MB.' },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString('base64');
    const id = crypto.randomUUID();
    const filename = file.name.slice(0, 200) || 'image';

    const db = await getDb();
    await db.insert(images).values({
      id,
      filename,
      mime_type: file.type,
      size: file.size,
      data: base64Data,
    });

    return NextResponse.json(
      {
        id,
        url: `/api/images/${id}`,
        filename,
        mimeType: file.type,
        size: file.size,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[POST /api/admin/images]', err);
    return NextResponse.json(
      { error: 'Failed to upload image.' },
      { status: 500 }
    );
  }
}
