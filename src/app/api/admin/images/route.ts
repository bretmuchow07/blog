import { NextRequest, NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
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

const CREATE_IMAGES_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS \`images\` (
  \`id\` text PRIMARY KEY NOT NULL,
  \`filename\` text NOT NULL,
  \`mime_type\` text NOT NULL,
  \`size\` integer NOT NULL,
  \`data\` text NOT NULL,
  \`created_at\` integer NOT NULL
);`;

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

function extractErrorDetails(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const causeMsg =
    err.cause instanceof Error
      ? err.cause.message
      : err.cause
        ? String(err.cause)
        : '';
  return [err.message, causeMsg].filter(Boolean).join(' | ');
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

    const record = {
      id,
      filename,
      mime_type: mimeType,
      size: file.size,
      data: base64Data,
    };

    const db = await getDb();
    try {
      await db.insert(images).values(record);
    } catch (insertErr) {
      const details = extractErrorDetails(insertErr);
      if (details.toLowerCase().includes('no such table')) {
        // Fallback if remote D1 migration hasn't been applied yet
        const { env } = await getCloudflareContext({ async: true });
        await env.DB.prepare(CREATE_IMAGES_TABLE_SQL).run();
        await db.insert(images).values(record);
      } else {
        throw insertErr;
      }
    }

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
    const details = extractErrorDetails(err);
    if (
      details.includes('SQLITE_TOOBIG') ||
      details.toLowerCase().includes('too big')
    ) {
      return NextResponse.json(
        { error: 'Image exceeds database row size limit.' },
        { status: 413 }
      );
    }
    return NextResponse.json(
      { error: `Failed to upload image: ${details || 'Unknown error'}` },
      { status: 500 }
    );
  }
}
