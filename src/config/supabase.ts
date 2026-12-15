import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('❌ Supabase env variables missing. Check your .env file.')
} else {
  console.log('✅ Supabase config loaded:', supabaseUrl)
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Test the connection — remove this after confirming it works
export const testConnection = async () => {
  try {
    const { error } = await supabase.from('products').select('count').limit(1)
    if (error) {
      console.error('❌ Supabase connection failed:', error.message)
    } else {
      console.log('✅ Supabase connected successfully')
    }
  } catch (err) {
    console.error('❌ Supabase connection error:', err)
  }
}
