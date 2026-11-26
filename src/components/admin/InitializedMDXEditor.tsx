'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  MDXEditor,
  type MDXEditorMethods,
  type MDXEditorProps,
  headingsPlugin,
  listsPlugin,
  quotePlugin,
  thematicBreakPlugin,
  markdownShortcutPlugin,
  codeBlockPlugin,
  codeMirrorPlugin,
  CodeMirrorEditor,
  tablePlugin,
  linkPlugin,
  linkDialogPlugin,
  imagePlugin,
  toolbarPlugin,
  diffSourcePlugin,
  UndoRedo,
  BoldItalicUnderlineToggles,
  BlockTypeSelect,
  CreateLink,
  InsertImage,
  InsertTable,
  InsertCodeBlock,
  ListsToggle,
  DiffSourceToggleWrapper,
  CodeToggle,
  ConditionalContents,
  ChangeCodeMirrorLanguage,
} from '@mdxeditor/editor';
import '@mdxeditor/editor/style.css';

export interface EditorProps extends Omit<MDXEditorProps, 'plugins'> {
  editorRef?: React.Ref<MDXEditorMethods>;
}

const supportedCodeLanguages = {
  ts: 'TypeScript',
  tsx: 'TypeScript (React)',
  js: 'JavaScript',
  jsx: 'JavaScript (React)',
  html: 'HTML',
  css: 'CSS',
  json: 'JSON',
  sql: 'SQL',
  bash: 'Bash',
  shell: 'Shell',
  text: 'Plain Text',
  csharp: 'C#',
  dart: 'Dart',
  python: 'Python',
  rust: 'Rust',
  go: 'Go',
  yaml: 'YAML',
  xml: 'XML',
  markdown: 'Markdown',
  '': 'Plain Text',
};

const MAX_UPLOAD_BYTES = 650 * 1024;
const MAX_IMAGE_DIMENSION = 1920;

async function optimizeImageForUpload(file: File): Promise<File> {
  const skipTypes = new Set([
    'image/gif',
    'image/svg+xml',
    'image/x-icon',
    'image/vnd.microsoft.icon',
  ]);
  const directlyAllowed = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/avif',
  ]);

  if (
    skipTypes.has(file.type) ||
    (directlyAllowed.has(file.type) && file.size <= MAX_UPLOAD_BYTES)
  ) {
    return file;
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }

  try {
    const scale = Math.min(
      1,
      MAX_IMAGE_DIMENSION / Math.max(bitmap.width, bitmap.height)
    );
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.drawImage(bitmap, 0, 0, width, height);

    for (const quality of [0.85, 0.7, 0.55]) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/webp', quality)
      );
      if (blob && (blob.size <= MAX_UPLOAD_BYTES || quality === 0.55)) {
        const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
        return new File([blob], `${baseName}.webp`, { type: 'image/webp' });
      }
    }
    return file;
  } finally {
    bitmap.close();
  }
}

export default function InitializedMDXEditor({
  editorRef,
  markdown,
  onChange,
  ...props
}: EditorProps) {
  const [isLightMode, setIsLightMode] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imageUploadError, setImageUploadError] = useState<string | null>(null);

  const handleImageUpload = useCallback(async (image: File): Promise<string> => {
    setImageUploadError(null);
    setIsUploadingImage(true);
    try {
      const optimizedImage = await optimizeImageForUpload(image);
      const formData = new FormData();
      formData.append('file', optimizedImage);

      const res = await fetch('/api/admin/images', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? 'Failed to upload image.');
      }

      const data = (await res.json()) as { url: string };
      return data.url;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to upload image.';
      setImageUploadError(message);
      throw err;
    } finally {
      setIsUploadingImage(false);
    }
  }, []);

  useEffect(() => {
    const updateTheme = () => {
      setIsLightMode(document.body.classList.contains('light-mode'));
    };

    updateTheme();

    const observer = new MutationObserver(updateTheme);
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    return () => observer.disconnect();
  }, []);

  return (
    <div
      className={`mdx-editor-wrapper ${
        isLightMode ? 'light-theme' : 'dark-theme'
      } rounded-md border border-[var(--border-color)] bg-[var(--surface-bg)] overflow-hidden transition-all focus-within:border-[var(--accent)] focus-within:ring-1 focus-within:ring-[var(--accent)]`}
    >
      {(isUploadingImage || imageUploadError) && (
        <div
          className={`flex items-center justify-between px-3 py-1.5 border-b border-[var(--border-color)] font-mono text-xs ${
            imageUploadError
              ? 'bg-[var(--accent-secondary)]/10 text-[var(--accent-secondary)]'
              : 'bg-[var(--surface-subtle)] text-[var(--accent)]'
          }`}
        >
          <span>
            {isUploadingImage
              ? 'Uploading image…'
              : `Image upload failed: ${imageUploadError}`}
          </span>
          {imageUploadError && !isUploadingImage && (
            <button
              type="button"
              onClick={() => setImageUploadError(null)}
              className="hover:opacity-80 ml-3"
            >
              ✕
            </button>
          )}
        </div>
      )}
      <MDXEditor
        ref={editorRef}
        markdown={markdown}
        onChange={onChange}
        contentEditableClassName={`prose ${
          isLightMode ? 'prose-neutral' : 'prose-invert'
        } max-w-none px-5 py-4 min-h-[380px] focus:outline-none text-[var(--text-primary)] font-sans leading-relaxed selection:bg-[var(--accent-secondary)]`}
        plugins={[
          headingsPlugin(),
          listsPlugin(),
          quotePlugin(),
          thematicBreakPlugin(),
          codeBlockPlugin({
            defaultCodeBlockLanguage: 'text',
            codeBlockEditorDescriptors: [
              {
                priority: -1,
                match: () => true,
                Editor: CodeMirrorEditor,
              },
            ],
          }),
          codeMirrorPlugin({
            codeBlockLanguages: supportedCodeLanguages,
            autoLoadLanguageSupport: true,
          }),
          tablePlugin(),
          linkPlugin(),
          linkDialogPlugin(),
          imagePlugin({
            imageUploadHandler: handleImageUpload,
          }),
          markdownShortcutPlugin(),
          diffSourcePlugin({ viewMode: 'rich-text' }),
          toolbarPlugin({
            toolbarContents: () => (
              <DiffSourceToggleWrapper>
                <div className="flex flex-wrap items-center gap-1 px-3 py-2 bg-[var(--surface-subtle)] border-b border-[var(--border-color)] text-xs">
                  <ConditionalContents
                    options={[
                      {
                        when: (editor) => editor?.editorType === 'codeblock',
                        contents: () => <ChangeCodeMirrorLanguage />,
                      },
                      {
                        fallback: () => (
                          <>
                            <UndoRedo />
                            <span className="w-px h-4 bg-[var(--border-color)] mx-1" />
                            <BlockTypeSelect />
                            <span className="w-px h-4 bg-[var(--border-color)] mx-1" />
                            <BoldItalicUnderlineToggles />
                            <CodeToggle />
                            <span className="w-px h-4 bg-[var(--border-color)] mx-1" />
                            <ListsToggle />
                            <CreateLink />
                            <InsertImage />
                            <InsertTable />
                            <InsertCodeBlock />
                          </>
                        ),
                      },
                    ]}
                  />
                </div>
              </DiffSourceToggleWrapper>
            ),
          }),
        ]}
        {...props}
      />
    </div>
  );
}
