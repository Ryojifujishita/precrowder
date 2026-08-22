'use client';

import { useEditor, EditorContent } from '@tiptap/react';
import { useRef } from 'react';
import { RICHTEXT_EXTENSIONS, type RichContent } from '@/lib/richtext.ts';

/**
 * note.com風のリッチテキスト編集（Phase 1: 見出し・太字・斜体・箇条書きのみ）。
 *
 * ★ セクションの外枠（4分割・表示順）は変えず、セクション内部だけを編集する
 *   （docs/project-page-spec.md §1.1 との両立。docs/phase1a 追記予定）。
 * ★ contentEditable は <textarea> と違い自動的に FormData へ値を持たない。
 *   送信直前に hidden input へ editor.getJSON() を同期する。
 */
export default function StoryEditor({
  name, label, hint, initialContent,
}: {
  name: string;
  label: string;
  hint?: string;
  initialContent: RichContent;
}) {
  const hiddenRef = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    extensions: RICHTEXT_EXTENSIONS,
    content: initialContent as never,
    immediatelyRender: false,
    onUpdate: ({ editor: e }) => {
      if (hiddenRef.current) hiddenRef.current.value = JSON.stringify(e.getJSON());
    },
  });

  return (
    <div className="story-editor">
      <label className="f">{label}</label>
      {hint && <p className="small muted" style={{ marginTop: -4, marginBottom: 8 }}>{hint}</p>}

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
        </div>
      )}

      <EditorContent editor={editor} className="story-editor-body" />
      <input ref={hiddenRef} type="hidden" name={name} defaultValue={JSON.stringify(initialContent)} />
    </div>
  );
}
