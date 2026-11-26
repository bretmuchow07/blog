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
      const formData = new FormData();
      formData.append('file', image);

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
