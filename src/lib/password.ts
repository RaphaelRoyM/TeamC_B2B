export const passwordRules = [
  { key: 'len',   text: 'At least 8 characters',              test: (p: string) => p.length >= 8 },
  { key: 'upper', text: 'An uppercase letter (A–Z)',          test: (p: string) => /[A-Z]/.test(p) },
  { key: 'lower', text: 'A lowercase letter (a–z)',           test: (p: string) => /[a-z]/.test(p) },
  { key: 'num',   text: 'A number (0–9)',                     test: (p: string) => /[0-9]/.test(p) },
  { key: 'sym',   text: 'A symbol (for example ! @ # $ %)',   test: (p: string) => /[^A-Za-z0-9\s]/.test(p) },
]

const MESSAGE = 'Password must have at least 8 characters, an uppercase letter, a lowercase letter, a number and a symbol.'

export const passwordError = (p: string) => (passwordRules.every((r) => r.test(p)) ? '' : MESSAGE)