import { createClient } from '@supabase/supabase-js'

// Paste your real values here directly
const SUPABASE_URL = 'https://sauzxpsmuxrcymtlqoqc.supabase.co/'
const SUPABASE_ANON_KEY = 'sb_publishable_WfN4Nv6sN17RUxM44fx_uw_qa3yFx4w'

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

const { data, error } = await supabase.from('products').select('count').limit(1)

if (error) {
  console.error('❌ Connection failed:', error.message)
} else {
  console.log('✅ Supabase connected successfully')
}
