import { useState, type InputHTMLAttributes } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { input } from '../styles/ui'
import { passwordRules } from '../lib/password'

export function PasswordInput({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative mt-1">
      <input {...props} type={show ? 'text' : 'password'} className={`${input} pr-12 ${className}`} />
      <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show}
        aria-label={show ? 'Hide password' : 'Show password'}
        className="absolute right-1 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-md text-[#4b5963] hover:bg-[#e6ebed]">
        {show ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
      </button>
    </div>
  )
}

export function PasswordChecklist({ value }: { value: string }) {
  return (
    <ul className="mt-2 space-y-0.5 text-xs font-normal" aria-label="Password requirements">
      {passwordRules.map((r) => {
        const ok = r.test(value)
        return (
          <li key={r.key} className={ok ? 'text-[#1d4d2f]' : 'text-[#4b5963]'}>
            <span aria-hidden>{ok ? '✓' : '○'}</span> {r.text}
            <span className="sr-only">{ok ? ' (done)' : ' (required)'}</span>
          </li>
        )
      })}
    </ul>
  )
}