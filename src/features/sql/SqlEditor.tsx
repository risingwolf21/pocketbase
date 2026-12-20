import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { PostgreSQL, sql } from '@codemirror/lang-sql'
import { bracketMatching, HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { EditorView, keymap, placeholder } from '@codemirror/view'
import { tags as t } from '@lezer/highlight'

/** Colours come from the app's CSS variables, so light and dark follow the system. */
const highlight = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword], color: 'var(--primary)', fontWeight: '600' },
  { tag: [t.string, t.special(t.string)], color: 'var(--live)' },
  { tag: [t.number, t.bool, t.null], color: 'var(--changing)' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--muted-foreground)', fontStyle: 'italic' },
  { tag: [t.typeName, t.standard(t.name)], color: 'var(--accent-foreground)' },
  { tag: t.special(t.name), color: 'var(--accent-foreground)' },
])

const theme = EditorView.theme({
  '&': { fontSize: '15px', backgroundColor: 'transparent', color: 'var(--foreground)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.6', minHeight: '9rem', maxHeight: '55dvh' },
  '.cm-content': { padding: '12px 0', caretColor: 'var(--primary)' },
  '.cm-line': { padding: '0 14px' },
  '.cm-cursor': { borderLeftColor: 'var(--primary)', borderLeftWidth: '2px' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
    backgroundColor: 'color-mix(in oklch, var(--primary) 22%, transparent) !important',
  },
  '.cm-placeholder': { color: 'var(--muted-foreground)' },
  '.cm-matchingBracket': { backgroundColor: 'var(--accent)', outline: 'none' },
})

export type SqlEditorHandle = {
  /** Replace the whole text, for queries loaded from history, saved queries or snippets. */
  setValue: (text: string) => void
  /** The text as the editor holds it now, which can be ahead of the last onChange React has rendered. */
  getValue: () => string | undefined
}

type Props = {
  /** Text at mount. The editor owns its text afterwards; use the handle to replace it. */
  initialValue: string
  onChange: (value: string) => void
  handle?: Ref<SqlEditorHandle>
  /** Called on Ctrl/Cmd+Enter. */
  onRun: () => void
  label: string
}

/** A CodeMirror 6 SQL editor tuned for phone keyboards: no autocorrect, no capitalisation, wrapped lines. */
export function SqlEditor({ initialValue, onChange, onRun, label, handle }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  // The latest callbacks, so the editor is created once and still calls the current ones.
  const latest = useRef({ onChange, onRun })
  useEffect(() => {
    latest.current = { onChange, onRun }
  })

  useEffect(() => {
    const editor = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: initialValue,
        extensions: [
          history(),
          bracketMatching(),
          sql({ dialect: PostgreSQL, upperCaseKeywords: false }),
          syntaxHighlighting(highlight),
          EditorView.lineWrapping,
          placeholder('select * from …'),
          keymap.of([
            {
              key: 'Mod-Enter',
              run: () => {
                latest.current.onRun()
                return true
              },
            },
            ...defaultKeymap,
            ...historyKeymap,
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) latest.current.onChange(update.state.doc.toString())
          }),
          EditorView.contentAttributes.of({
            'aria-label': label,
            autocapitalize: 'off',
            autocorrect: 'off',
            autocomplete: 'off',
            spellcheck: 'false',
            enterkeyhint: 'enter',
          }),
          theme,
        ],
      }),
    })
    view.current = editor
    return () => {
      editor.destroy()
      view.current = null
    }
    // Created once. The editor is not controlled: feeding React state back in races fast typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useImperativeHandle(handle, () => ({
    setValue: (text) => {
      const editor = view.current
      if (!editor) return
      editor.dispatch({
        changes: { from: 0, to: editor.state.doc.length, insert: text },
        selection: { anchor: text.length },
      })
      editor.focus()
    },
    getValue: () => view.current?.state.doc.toString(),
  }))

  return <div ref={host} className="min-w-0" />
}
