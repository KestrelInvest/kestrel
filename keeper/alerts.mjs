// Watchdog re-checks before alarming; console always, Telegram optional.
const pending = new Map();
export async function alert(level, key, msg, recheck) {
  if (recheck) { const again = await recheck().catch(() => true); if (!again) { pending.delete(key); return; } }
  const n = (pending.get(key) || 0) + 1; pending.set(key, n);
  const line = `[${level}] ${key}: ${msg}`; console.error(line);
  if (process.env.TG_BOT_TOKEN && process.env.TG_CHAT_ID && (level === "FATAL" || n === 1)) {
    try { await fetch(`https://api.telegram.org/bot${process.env.TG_BOT_TOKEN}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chat_id: process.env.TG_CHAT_ID, text: `Kestrel keeper ${line}` }) }); } catch {}
  }
}
export const clear = (key) => pending.delete(key);
