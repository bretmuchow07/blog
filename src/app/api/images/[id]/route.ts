import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { images } from '@/db/schema';

interface RouteContext {
  params: Promise<{ id: string }>;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!id || !UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'Invalid image ID.' }, { status: 400 });
    }

    const db = await getDb();
    const [image] = await db
      .select({
        mime_type: images.mime_type,
        data: images.data,
      })
      .from(images)
      .where(eq(images.id, id))
      .limit(1);

    if (!image) {
      return NextResponse.json({ error: 'Image not found.' }, { status: 404 });
    }

    const bytes = Buffer.from(image.data, 'base64');

    return new NextResponse(bytes, {
      status: 200,
      headers: {
        'Content-Type': image.mime_type,
        'Content-Length': bytes.length.toString(),
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    console.error('[GET /api/images/[id]]', err);
    return NextResponse.json(
      { error: 'Failed to load image.' },
      { status: 500 }
    );
  }
}
