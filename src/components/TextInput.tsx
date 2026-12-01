import { clsx } from 'clsx'
import { X } from 'lucide-react'
import { useRef, useState, type ChangeEvent, type InputHTMLAttributes, type Ref } from 'react'

/** Classes that place the box in its row or grid: they go on the wrapper, not the input. */
const LAYOUT =
  /^(?:[a-z0-9]+:)*!?(?:flex-1|flex-none|grow|grow-0|shrink|shrink-0|basis-\S+|col-span-\S+|col-start-\S+|row-span-\S+|w-\S+|max-w-\S+|min-w-\S+|self-\S+|justify-self-\S+|order-\S+|m-\S+|mx-\S+|my-\S+|mt-\S+|mb-\S+|ml-\S+|mr-\S+|ms-\S+|me-\S+|-m\S*)$/

export type TextInputProps = InputHTMLAttributes<HTMLInputElement> & {
  /** Called on Enter, when the box loses focus, and after the X empties it. */
  onCommit?: (value: string) => void
  ref?: Ref<HTMLInputElement>
}

/**
 * The app's text box: an X inside it empties it (as on the Tactics player pickers). A number
 * box (type="number" or a numeric inputMode) takes only digits (and a decimal mark or minus
 * sign where the box allows them), with no up/down arrows.
 */
export function TextInput({ className, type, onCommit, onChange, ref, ...props }: TextInputProps) {
  const inner = useRef<HTMLInputElement | null>(null)
  const numeric =
    type === 'number' || props.inputMode === 'numeric' || props.inputMode === 'decimal'
  const decimal =
    props.inputMode === 'decimal' ||
    (type === 'number' && props.step !== undefined && !Number.isInteger(Number(props.step)))
  const negative = type === 'number' && props.min !== undefined && Number(props.min) < 0
  const allowed = new RegExp(`^${negative ? '-?' : ''}[0-9]*${decimal ? '([.,][0-9]*)?' : ''}$`)
  const classes = (className ?? '').split(/\s+/).filter(Boolean)
  const outer = classes.filter((c) => LAYOUT.test(c))
  const own = classes.filter((c) => !LAYOUT.test(c))
  const value = props.value ?? props.defaultValue
  const empty = value === undefined || value === null || String(value) === ''
  const canClear = !empty && !props.disabled && !props.readOnly

  const change = (e: ChangeEvent<HTMLInputElement>) => {
    if (numeric && !allowed.test(e.target.value)) return
    onChange?.(e)
  }
  const clear = () => {
    const el = inner.current
    if (!el) return
    // Through the input's own setter, so React sees a normal change
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(el, '')
    el.dispatchEvent(new Event('input', { bubbles: true }))
    onCommit?.('')
    el.focus()
  }
  return (
    <span className={clsx('relative inline-flex min-w-0 items-center', outer)}>
      <input
        {...props}
        ref={(el) => {
          inner.current = el
          if (typeof ref === 'function') ref(el)
          else if (ref) ref.current = el
        }}
        type={numeric ? 'text' : (type ?? 'text')}
        inputMode={numeric ? (decimal ? 'decimal' : 'numeric') : props.inputMode}
        onChange={change}
        onKeyDown={(e) => {
          props.onKeyDown?.(e)
          if (e.key === 'Enter') onCommit?.(e.currentTarget.value)
        }}
        onBlur={(e) => {
          props.onBlur?.(e)
          onCommit?.(e.currentTarget.value)
        }}
        className={clsx(own, 'w-full', canClear && 'pr-9')}
      />
      {canClear && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Clear"
          title="Clear"
          onMouseDown={(e) => e.preventDefault()}
          onClick={clear}
          className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted hover:bg-bg/60 hover:text-text"
        >
          <X className="size-4" aria-hidden />
        </button>
      )}
    </span>
  )
}

/**
 * A search box for a list on the page: what is typed applies on Enter, when the box loses
 * focus, or when the X empties it — not at every letter.
 */
export function SearchInput({
  value,
  onSearch,
  ...props
}: Omit<TextInputProps, 'value' | 'onChange' | 'onCommit'> & {
  value: string
  onSearch: (value: string) => void
}) {
  const [text, setText] = useState(value)
  const [prev, setPrev] = useState(value)
  if (prev !== value) {
    setPrev(value)
    setText(value)
  }
  return (
    <TextInput
      type="search"
      {...props}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onCommit={(v) => v !== value && onSearch(v)}
    />
  )
}
