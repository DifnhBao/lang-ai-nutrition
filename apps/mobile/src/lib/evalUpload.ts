import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import type { EvalSampleKind } from '../shared/schemas/domain';
import type { ParseResponse } from '../shared/schemas/parse';
import { supabase } from './supabase';

export const EVAL_MEDIA_BUCKET = 'eval-media';

export interface SubmitEvalSampleParams {
  userId: string;
  sampleKind: EvalSampleKind;
  mediaUri?: string | null;
  inputText?: string | null;
  rawAiOutput: ParseResponse;
  expected: Record<string, unknown>;
  notes?: string | null;
}

export interface SubmitEvalSampleResult {
  id: string;
  storagePath: string | null;
}

function mediaMetadataForKind(kind: EvalSampleKind): {
  ext: string;
  contentType: string;
} | null {
  if (kind === 'audio') {
    return { ext: 'm4a', contentType: 'audio/mp4' };
  }
  if (kind === 'image_label' || kind === 'image_receipt') {
    return { ext: 'jpg', contentType: 'image/jpeg' };
  }
  return null;
}

/**
 * Thu mẫu Eval CHỦ ĐỘNG (opt-in — R4):
 * - Chỉ được gọi khi người dùng bấm rõ ràng nút "Đưa vào bộ eval".
 * - Nếu có tệp media cục bộ (.m4a / .jpg), tải lên private bucket `eval-media`
 *   theo đúng đường dẫn RLS `<user_id>/<uuid>.<ext>`.
 * - Ghi 1 dòng vào `public.eval_samples` khớp schema `20261125000001_init_schema.sql`.
 */
export async function submitEvalSample(
  params: SubmitEvalSampleParams,
): Promise<SubmitEvalSampleResult> {
  const { userId, sampleKind, mediaUri, inputText, rawAiOutput, expected, notes } = params;

  let storagePath: string | null = null;
  const mediaMeta = mediaMetadataForKind(sampleKind);

  if (mediaMeta && mediaUri) {
    const localFile = new File(mediaUri);
    if (!localFile.exists) {
      throw new Error('Tệp âm thanh/ảnh cục bộ không còn tồn tại để gửi eval.');
    }

    const bytes = await localFile.bytes();
    if (!bytes || bytes.byteLength === 0) {
      throw new Error('Tệp media rỗng, không thể tải lên bộ eval.');
    }

    const objectId = Crypto.randomUUID();
    storagePath = `${userId}/${objectId}.${mediaMeta.ext}`;

    const { error: uploadErr } = await supabase.storage
      .from(EVAL_MEDIA_BUCKET)
      .upload(storagePath, bytes, {
        contentType: mediaMeta.contentType,
        upsert: false,
      });

    if (uploadErr) {
      throw new Error(`Không tải được tệp lên eval-media: ${uploadErr.message}`);
    }
  }

  const { data, error: insertErr } = await supabase
    .from('eval_samples')
    .insert({
      user_id: userId,
      sample_kind: sampleKind,
      storage_path: storagePath,
      input_text: inputText ?? rawAiOutput.transcript ?? null,
      raw_ai_output: rawAiOutput,
      expected,
      notes: notes ?? null,
    })
    .select('id')
    .single();

  if (insertErr) {
    // Dọn file vừa tải lên nếu bước insert eval_samples gặp lỗi
    if (storagePath) {
      await supabase.storage
        .from(EVAL_MEDIA_BUCKET)
        .remove([storagePath])
        .catch(() => undefined);
    }
    throw new Error(`Không lưu được mẫu eval: ${insertErr.message}`);
  }

  return {
    id: String(data.id),
    storagePath,
  };
}
