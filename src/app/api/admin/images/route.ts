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
  'image/svg+xml',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
};

// 700 KB raw limit (~933 KB base64, safely under D1's 1 MB parameter/row limit)
const MAX_IMAGE_SIZE_BYTES = 700 * 1024;

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function resolveMimeType(file: File): string {
  if (file.type && ALLOWED_MIME_TYPES.has(file.type)) {
    return file.type;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return EXT_TO_MIME[ext] ?? file.type;
}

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

    const mimeType = resolveMimeType(file);
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        {
          error:
            'Unsupported image format. Allowed formats: JPEG, PNG, WebP, GIF, AVIF, SVG, ICO.',
        },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > MAX_IMAGE_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'Image must be between 1 byte and 700 KB.' },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const base64Data = uint8ArrayToBase64(bytes);
    const id = crypto.randomUUID();
    const filename = file.name.slice(0, 200) || 'image';

    const db = await getDb();
    await db.insert(images).values({
      id,
      filename,
      mime_type: mimeType,
      size: file.size,
      data: base64Data,
    });

    return NextResponse.json(
      {
        id,
        url: `/api/images/${id}`,
        filename,
        mimeType,
        size: file.size,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[POST /api/admin/images]', err);
    const message = err instanceof Error ? err.message : '';
    if (message.includes('no such table')) {
      return NextResponse.json(
        { error: 'Images table not initialized. Run remote D1 migrations.' },
        { status: 500 }
      );
    }
    if (message.includes('SQLITE_TOOBIG') || message.includes('too big')) {
      return NextResponse.json(
        { error: 'Image exceeds database row size limit.' },
        { status: 413 }
      );
    }
    return NextResponse.json(
      { error: 'Failed to upload image.' },
      { status: 500 }
    );
  }
}
