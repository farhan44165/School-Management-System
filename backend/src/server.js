import bcrypt from 'bcryptjs';
import app from './app.js';
import { SERVER_PORT, USER_ROLES } from './config/env.js';
import { db } from './storage/db.js';
import { ensureMonthlyAutomation } from './services/monthlyAutomation.js';

// Wait for the database driver to finish booting (Supabase hydration is async).
// JsonDatabase boots synchronously so .ready() resolves immediately there.
if (typeof db.ready === 'function') {
  await db.ready();
}

// Sync School Admin credentials from environment variables (optional).
// Set ADMIN_EMAIL and ADMIN_PASSWORD in Railway / backend/.env so you can view
// or change the admin login directly from your environment variables.
async function syncAdminFromEnv() {
  const envEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const envPassword = process.env.ADMIN_PASSWORD || '';
  if (!envPassword && !envEmail) return;

  if (envPassword && envPassword.length < 6) {
    console.warn('  [Admin Sync] Skipped: ADMIN_PASSWORD must be at least 6 characters.');
    return;
  }

  const state = db.read();
  const admin = state.users.find((u) =>
    u.role === USER_ROLES.ADMIN && (!envEmail || u.email.toLowerCase() === envEmail)
  ) || state.users.find((u) => u.role === USER_ROLES.ADMIN);

  if (!admin) {
    console.warn('  [Admin Sync] Skipped: no School Admin user found.');
    return;
  }

  const emailChanged = envEmail && admin.email.toLowerCase() !== envEmail;
  const passwordChanged = envPassword ? !(await bcrypt.compare(envPassword, admin.passwordHash)) : false;
  const needsReactivate = admin.status !== 'Active';

  if (!emailChanged && !passwordChanged && !needsReactivate) return;

  const newHash = passwordChanged ? await bcrypt.hash(envPassword, 10) : admin.passwordHash;
  await db.commit((draft) => {
    const target = draft.users.find((u) => u.id === admin.id);
    if (!target) return;
    if (emailChanged) target.email = envEmail;
    if (passwordChanged) target.passwordHash = newHash;
    target.status = 'Active';
    db.appendAudit(draft, {
      user: { id: 'system', name: 'Env Sync', role: USER_ROLES.ADMIN },
      action: 'ADMIN_SYNCED_FROM_ENV',
      module: 'Auth',
      details: `School Admin credentials synced from environment variables (${target.email}).`,
    });
  });
  console.log(`  [Admin Sync] Updated School Admin credentials from env (${envEmail || admin.email}).`);
}

try {
  await syncAdminFromEnv();
} catch (err) {
  console.error('  [Admin Sync] Failed:', err.message);
}

const server = app.listen(SERVER_PORT, async () => {
  const { schoolName, timezone } = db.read().settings;
  try {
    const autoRes = await ensureMonthlyAutomation();
    if (autoRes.invoicesCreated || autoRes.payrollsCreated) {
      console.log(`  [Auto-1st] Generated ${autoRes.invoicesCreated} challans, ${autoRes.payrollsCreated} salary slips (${autoRes.onLeaveHeld.length} on leave held).`);
    }
  } catch (err) {
    console.error('  [Auto-1st] Monthly automation error:', err.message);
  }
  setInterval(() => ensureMonthlyAutomation().catch(() => {}), 60 * 60 * 1000).unref();
  console.log('--------------------------------------------------');
  console.log(`  ${schoolName} - Backend API Running`);
  console.log(`  URL      : http://localhost:${SERVER_PORT}/api`);
  console.log(`  Timezone : ${timezone}`);
  console.log('--------------------------------------------------');
});

export default server;


