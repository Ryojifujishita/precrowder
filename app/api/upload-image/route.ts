import { NextResponse, type NextRequest } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getAuthedUser, createServiceClient } from '@/lib/supabase/server.ts';

/**
 * エディタからの画像アップロード（クリップボード貼り付け・ファイル選択）。
 *
 * ★ 実行者ログイン必須。誰でもアップロードできる穴を残さない
 *   （Storage バケット自体は public だが、書き込みは storage.objects の
 *   RLS で anon/authenticated から拒否され、このAPI経由のservice_role
 *   アップロードのみが書き込める）。
 * ★ サイズ・MIME制限はバケット側（file_size_limit/allowed_mime_types）に
 *   加え、ここでも二重にチェックする。
 */

const MAX_BYTES = 5 * 1024 * 1024; // 5MB
const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const EXT_BY_MIME: Record<string, string> = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif',
};

export async function POST(request: NextRequest) {
  const user = await getAuthedUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const formData = await request.formData();
  const file = formData.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'file is required' }, { status: 400 });

  if (!ALLOWED_MIME.has(file.type)) {
    return NextResponse.json({ error: 'unsupported file type' }, { status: 415 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'file too large (max 5MB)' }, { status: 413 });
  }

  const ext = EXT_BY_MIME[file.type];
  const path = `${user.id}/${randomUUID()}.${ext}`;

  const supabase = createServiceClient();
  const { error } = await supabase.storage
    .from('project-images')
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) return NextResponse.json({ error: 'upload failed' }, { status: 500 });

  const { data } = supabase.storage.from('project-images').getPublicUrl(path);
  return NextResponse.json({ url: data.publicUrl });
}
