import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { GlassModal } from '@/components/layout/GlassModal'
import { clampCustomInputText } from '@/lib/antiCheat'
import { MONKEYTYPE_LANGUAGES } from '@/lib/monkeytypeData'

export function LanguagePickerDialog({
  open,
  onOpenChange,
  selectedId,
  onSelect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedId: string
  onSelect: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const [activeIdx, setActiveIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()

  const filtered = MONKEYTYPE_LANGUAGES.filter(lang => {
    const q = query.trim().toLowerCase()
    if (!q) return true
    return lang.label.toLowerCase().includes(q) || lang.subtitle.toLowerCase().includes(q)
  })

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActiveIdx(Math.max(0, MONKEYTYPE_LANGUAGES.findIndex(lang => lang.id === selectedId)))
    const frame = requestAnimationFrame(() => inputRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [open, selectedId])

  const activeId = filtered[activeIdx] ? `${listId}-${filtered[activeIdx].id}` : undefined
  useEffect(() => {
    if (open && activeId) document.getElementById(activeId)?.scrollIntoView({block: 'nearest'})
  }, [open, activeId])

  function choose(id: string) {
    onSelect(id)
    onOpenChange(false)
  }

  return (
    <GlassModal title="Word List" open={open} setOpen={onOpenChange}>
      <div className="monkey-lang-search">
        <input
          ref={inputRef}
          type="search"
          className="modal-input"
          placeholder="Search language..."
          aria-label="Search language"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          value={query}
          onChange={e => {
            setQuery(e.target.value)
            setActiveIdx(0)
          }}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActiveIdx(idx => Math.min(Math.max(0, filtered.length - 1), idx + 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActiveIdx(idx => Math.max(0, idx - 1))
            } else if (e.key === 'Enter' && filtered[activeIdx]) {
              e.preventDefault()
              choose(filtered[activeIdx].id)
            }
          }}
        />
        <ul id={listId} className="monkey-lang-list" role="listbox" aria-label="Available word lists">
          {filtered.length === 0 ? (
            <li className="monkey-lang-empty">No matching word lists.</li>
          ) : (
            filtered.map((lang, idx) => {
              const selected = lang.id === selectedId
              const highlighted = idx === activeIdx
              return (
                <li key={lang.id} id={`${listId}-${lang.id}`} role="option" aria-selected={selected}
                  className={`monkey-lang-item${selected ? ' is-selected' : ''}${highlighted ? ' is-active' : ''}`}
                  onClick={() => choose(lang.id)}>
                    <span className="monkey-lang-main">
                      <strong>{lang.label}</strong>
                      <small>{lang.subtitle}</small>
                    </span>
                    <span className="monkey-lang-badge">{selected ? 'Active' : lang.wordCountHint}</span>
                </li>
              )
            })
          )}
        </ul>
      </div>
    </GlassModal>
  )
}

export function NumberPromptDialog({
  open,
  onOpenChange,
  title,
  help,
  initialValue,
  min,
  max,
  onApply,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  help: string
  initialValue: number
  min: number
  max: number
  onApply: (value: number) => void
}) {
  const [raw, setRaw] = useState(String(initialValue))
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setRaw(String(initialValue))
    setError('')
    requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    })
  }, [open, initialValue])

  function submit(e: FormEvent) {
    e.preventDefault()
    const num = Number(raw.trim())
    if (!Number.isInteger(num) || num < min || num > max) {
      setError(`Enter a whole number between ${min} and ${max}.`)
      return
    }
    onApply(num)
    onOpenChange(false)
  }

  return (
    <GlassModal title={title} open={open} setOpen={onOpenChange}>
      <p className="modal-help">{help}</p>
      <form onSubmit={submit} noValidate>
        <input
          ref={inputRef}
          type="number"
          min={min}
          max={max}
          className="modal-input"
          value={raw}
          onChange={e => {
            setRaw(e.target.value)
            setError('')
          }}
        />
        {error && (
          <p className="modal-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={() => onOpenChange(false)}>
            Cancel <kbd>Esc</kbd>
          </button>
          <button type="submit" className="btn btn--primary">
            Apply <kbd>Enter</kbd>
          </button>
        </div>
      </form>
    </GlassModal>
  )
}

export function CustomTextDialog({
  open,
  onOpenChange,
  initialText,
  onApply,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialText: string
  onApply: (text: string) => void
}) {
  const [text, setText] = useState(initialText)
  const [error, setError] = useState('')
  const areaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!open) return
    setText(initialText)
    setError('')
    requestAnimationFrame(() => areaRef.current?.focus())
  }, [open, initialText])

  function submit(e: FormEvent) {
    e.preventDefault()
    const bounded = clampCustomInputText(text.trim())
    if (!bounded) {
      setError('Paste or enter at least one word.')
      return
    }
    onApply(bounded)
    onOpenChange(false)
  }

  return (
    <GlassModal title="Custom Text" open={open} setOpen={onOpenChange}>
      <p className="modal-help">Paste or type the words you want to practice.</p>
      <form onSubmit={submit} noValidate>
        <textarea
          ref={areaRef}
          rows={5}
          className="modal-input monkey-custom-textarea"
          value={text}
          onChange={e => {
            setText(e.target.value)
            setError('')
          }}
          placeholder="Type or paste custom words..."
        />
        {error && (
          <p className="modal-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={() => onOpenChange(false)}>
            Cancel <kbd>Esc</kbd>
          </button>
          <button type="submit" className="btn btn--primary">
            Use Text
          </button>
        </div>
      </form>
    </GlassModal>
  )
}
