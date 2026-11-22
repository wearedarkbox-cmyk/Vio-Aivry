const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'registered-users.json');
const MAX_USERS = 5;

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch (e) {}
}

function loadLocalUsers() {
  try {
    if (fs.existsSync(USERS_FILE)) {
      const data = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
      if (Array.isArray(data)) return data;
    }
  } catch (e) {}
  return [];
}

function saveLocalUsers(users) {
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
  } catch (e) {
    console.error('[auth-limit] Error saving local users:', e.message);
  }
}

function getSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return createClient(url, key, { auth: { persistSession: false } });
}

async function getUserCount() {
  const supabase = getSupabaseClient();
  let supabaseCount = 0;

  try {
    const { count, error } = await supabase
      .from('profiles')
      .select('*', { count: 'exact', head: true });
    if (!error && typeof count === 'number') {
      supabaseCount = count;
    }
  } catch (e) {
    console.warn('[auth-limit] Failed to query profiles count:', e.message);
  }

  const localUsers = loadLocalUsers();
  // Count is the max of Supabase profiles and local tracking list
  const effectiveCount = Math.max(supabaseCount, localUsers.length);
  return {
    count: effectiveCount,
    max: MAX_USERS,
    allowed: effectiveCount < MAX_USERS
  };
}

async function recordUser(user) {
  if (!user || !user.id) return;
  const users = loadLocalUsers();
  const existing = users.find(u => u.id === user.id || (user.email && u.email === user.email));
  if (!existing) {
    users.push({
      id: user.id,
      email: user.email || '',
      createdAt: user.created_at || new Date().toISOString()
    });
    saveLocalUsers(users);
  }
}

async function removeUser(userId) {
  if (!userId) return;
  const users = loadLocalUsers();
  const filtered = users.filter(u => u.id !== userId);
  saveLocalUsers(filtered);

  // Also remove from Supabase profiles
  const supabase = getSupabaseClient();
  try {
    await supabase.from('profiles').delete().eq('user_id', userId);
  } catch (e) {
    console.warn('[auth-limit] Error deleting profile from Supabase:', e.message);
  }

  // Also try admin delete if service role key allows
  try {
    if (supabase.auth && supabase.auth.admin && supabase.auth.admin.deleteUser) {
      await supabase.auth.admin.deleteUser(userId);
    }
  } catch (e) {
    console.warn('[auth-limit] Admin deleteUser notice:', e.message);
  }
}

module.exports = {
  MAX_USERS,
  getUserCount,
  recordUser,
  removeUser
};
