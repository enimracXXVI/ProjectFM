import { clsx } from 'clsx'
import { X } from 'lucide-react'
import {
  memo,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type Ref,
} from 'react'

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
/** The X inside a box: drawn once, not again at every key. */
const ClearButton = memo(function ClearButton({ onClear }: { onClear: () => void }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label="Clear"
      title="Clear"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClear}
      className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted hover:bg-bg/60 hover:text-text"
    >
      <X className="size-4" aria-hidden />
    </button>
  )
})

/** Wrapper and input classes for a className, worked out once per className. */
const split = new Map<string, [string, string]>()
function splitClasses(className: string): [string, string] {
  let got = split.get(className)
  if (!got) {
    const classes = className.split(/\s+/).filter(Boolean)
    got = [
      clsx('relative inline-flex min-w-0 items-center', ...classes.filter((c) => LAYOUT.test(c))),
      clsx(...classes.filter((c) => !LAYOUT.test(c)), 'w-full'),
    ]
    split.set(className, got)
  }
  return got
}

const DIGITS = /^[0-9]*$/
const DECIMAL = /^[0-9]*([.,][0-9]*)?$/
const SIGNED = /^-?[0-9]*$/
const SIGNED_DECIMAL = /^-?[0-9]*([.,][0-9]*)?$/
const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set

export function TextInput({ className, type, onCommit, onChange, ref, ...props }: TextInputProps) {
  const inner = useRef<HTMLInputElement | null>(null)
  const numeric =
    type === 'number' || props.inputMode === 'numeric' || props.inputMode === 'decimal'
  const decimal =
    props.inputMode === 'decimal' ||
    (type === 'number' && props.step !== undefined && !Number.isInteger(Number(props.step)))
  const negative = type === 'number' && props.min !== undefined && Number(props.min) < 0
  const allowed = negative ? (decimal ? SIGNED_DECIMAL : SIGNED) : decimal ? DECIMAL : DIGITS
  const [outerClass, inputClass] = splitClasses(className ?? '')
  const value = props.value ?? props.defaultValue
  const canClear =
    value !== undefined && value !== null && value !== '' && !props.disabled && !props.readOnly
  const setRef = useCallback(
    (el: HTMLInputElement | null) => {
      inner.current = el
      if (typeof ref === 'function') ref(el)
      else if (ref) ref.current = el
    },
    [ref],
  )

  // The X keeps the same handler across renders, so it does not redraw at every key
  const commitRef = useRef(onCommit)
  useLayoutEffect(() => {
    commitRef.current = onCommit
  })
  const clear = useCallback(() => {
    const el = inner.current
    if (!el) return
    // Through the input's own setter, so React sees a normal change
    valueSetter?.call(el, '')
    el.dispatchEvent(new Event('input', { bubbles: true }))
    commitRef.current?.('')
    el.focus()
  }, [])
  return (
    <span className={outerClass}>
      <input
        {...props}
        ref={setRef}
        type={numeric ? 'text' : (type ?? 'text')}
        inputMode={numeric ? (decimal ? 'decimal' : 'numeric') : props.inputMode}
        onChange={
          numeric
            ? (e: ChangeEvent<HTMLInputElement>) => {
                if (allowed.test(e.target.value)) onChange?.(e)
              }
            : onChange
        }
        onKeyDown={
          onCommit
            ? (e) => {
                props.onKeyDown?.(e)
                if (e.key === 'Enter') onCommit(e.currentTarget.value)
              }
            : props.onKeyDown
        }
        onBlur={
          onCommit
            ? (e) => {
                props.onBlur?.(e)
                onCommit(e.currentTarget.value)
              }
            : props.onBlur
        }
        className={canClear ? `${inputClass} pr-9` : inputClass}
      />
      {canClear && <ClearButton onClear={clear} />}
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
