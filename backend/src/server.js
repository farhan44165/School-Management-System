import app from './app.js';
import { SERVER_PORT } from './config/env.js';
import { db } from './storage/db.js';
import { ensureMonthlyAutomation } from './services/monthlyAutomation.js';

// Wait for the database driver to finish booting (Supabase hydration is async).
// JsonDatabase boots synchronously so .ready() resolves immediately there.
if (typeof db.ready === 'function') {
  await db.ready();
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


