#!/usr/bin/env node
// =============================================================================
// create-review-account — Makes the account App Review signs in with
// =============================================================================
// Apple requires working demo credentials for any app with a sign-in screen.
// This creates a real Supabase user with the anon key (the same path the app
// itself uses), so there is no demo-mode branch shipped in the app binary.
//
//   node scripts/create-review-account.mjs appreview@yourdomain.com
//
// Paste the printed credentials into App Store Connect -> App Review
// Information. See docs/APP_STORE_SUBMISSION.md.

import { randomBytes } from 'node:crypto';

import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const [email, providedPassword] = process.argv.slice(2);

if (!email) {
  console.error('Usage: node scripts/create-review-account.mjs <email> [password]');
  process.exit(1);
}

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;

for (const [name, value] of [['SUPABASE_URL', url], ['SUPABASE_ANON_KEY', anonKey]]) {
  if (!value) {
    console.error(`Missing ${name}. Copy .env.example to .env and fill it in.`);
    process.exit(1);
  }
}

const password = providedPassword ?? randomBytes(15).toString('base64url');

const supabase = createClient(url, anonKey);
const { data, error } = await supabase.auth.signUp({ email, password });

if (error) {
  console.error(`Sign-up failed: ${error.message}`);
  process.exit(1);
}

// Supabase deliberately returns a success shape for an address that already
// exists, to avoid leaking which emails are registered. An empty identities
// array is the tell.
if (data.user && data.user.identities && data.user.identities.length === 0) {
  console.error(`${email} is already registered. Use a different address, or reset`);
  console.error('its password in the Supabase dashboard (Authentication -> Users).');
  process.exit(1);
}

console.log('App Store review account created.\n');
console.log(`  Email:    ${email}`);
console.log(`  Password: ${password}\n`);

if (!data.session) {
  console.log('This project has email confirmation enabled, so the account is not');
  console.log('usable yet. Confirm the user in the Supabase dashboard');
  console.log('(Authentication -> Users -> ... -> Confirm email) before submitting,');
  console.log('or the reviewer will not be able to sign in.');
}
