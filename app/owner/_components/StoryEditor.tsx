'use client';

import { useEditor, EditorContent, type Editor } from '@tiptap/react';
import { useRef, useState } from 'react';
import { RICHTEXT_EXTENSIONS, type RichContent } from '@/lib/richtext.ts';

/**
 * note.com風のリッチテキスト編集。
 *
 * ★ セクションの外枠（4分割・表示順）は変えず、セクション内部だけを編集する
 *   （docs/project-page-spec.md §1.1 との両立。docs/phase1a 追記予定）。
 * ★ contentEditable は <textarea> と違い自動的に FormData へ値を持たない。
 *   送信直前に hidden input へ editor.getJSON() を同期する。
 * ★ 画像はクリップボード貼り付け・ドラッグ&ドロップ・ファイル選択の
 *   いずれからも app/api/upload-image 経由でアップロードする。
 */

async function uploadImage(file: File): Promise<string | null> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch('/api/upload-image', { method: 'POST', body: formData });
  if (!res.ok) return null;
  const { url } = await res.json();
  return url as string;
}

function insertImageFromFile(editor: Editor, file: File, onError: (msg: string) => void) {
  if (!file.type.startsWith('image/')) return;
  uploadImage(file).then((url) => {
    if (url) editor.chain().focus().setImage({ src: url }).run();
    else onError('画像のアップロードに失敗しました。');
  });
}

export default function StoryEditor({
  name, label, hint, initialContent,
}: {
  name: string;
  label: string;
  hint?: string;
  initialContent: RichContent;
}) {
  const hiddenRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const editor = useEditor({
    extensions: RICHTEXT_EXTENSIONS,
    content: initialContent as never,
    immediatelyRender: false,
    onUpdate: ({ editor: e }) => {
      if (hiddenRef.current) hiddenRef.current.value = JSON.stringify(e.getJSON());
    },
    editorProps: {
      handlePaste: (_view, event) => {
        const items = event.clipboardData?.items;
        if (!items) return false;
        const imageItem = [...items].find((i) => i.type.startsWith('image/'));
        if (!imageItem) return false;
        const file = imageItem.getAsFile();
        if (!file || !editor) return false;
        event.preventDefault();
        insertImageFromFile(editor, file, setUploadError);
        return true;
      },
      handleDrop: (_view, event) => {
        const file = event.dataTransfer?.files?.[0];
        if (!file || !file.type.startsWith('image/') || !editor) return false;
        event.preventDefault();
        insertImageFromFile(editor, file, setUploadError);
        return true;
      },
    },
  });

  return (
    <div className="story-editor">
      <label className="f">{label}</label>
      {hint && <p className="small muted" style={{ marginTop: -4, marginBottom: 8 }}>{hint}</p>}
      {uploadError && <p className="small" style={{ color: 'var(--err-text)', marginBottom: 6 }}>{uploadError}</p>}

      {editor && (
        <div className="story-editor-toolbar">
          <button type="button" className={editor.isActive('heading', { level: 2 }) ? 'on' : ''}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>見出し</button>
          <button type="button" className={editor.isActive('heading', { level: 3 }) ? 'on' : ''}
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>小見出し</button>
          <button type="button" className={editor.isActive('bold') ? 'on' : ''}
            onClick={() => editor.chain().focus().toggleBold().run()}><strong>B</strong></button>
          <button type="button" className={editor.isActive('italic') ? 'on' : ''}
            onClick={() => editor.chain().focus().toggleItalic().run()}><em>I</em></button>
          <button type="button" className={editor.isActive('bulletList') ? 'on' : ''}
            onClick={() => editor.chain().focus().toggleBulletList().run()}>・箇条書き</button>
          <button type="button" className={editor.isActive('orderedList') ? 'on' : ''}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}>1. 番号付き</button>
          <button type="button" onClick={() => {
            const url = window.prompt('YouTubeの動画URLを貼り付けてください');
            if (url) editor.commands.setYoutubeVideo({ src: url });
          }}>▶ 動画を埋め込む</button>
          <button type="button" onClick={() => fileInputRef.current?.click()}>🖼 画像を挿入</button>
          <input
            ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) insertImageFromFile(editor, file, setUploadError);
              e.target.value = '';
            }}
          />
        </div>
      )}

      <EditorContent editor={editor} className="story-editor-body" />
      <input ref={hiddenRef} type="hidden" name={name} defaultValue={JSON.stringify(initialContent)} />
    </div>
  );
}
