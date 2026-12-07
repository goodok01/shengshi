let nextReadAt = 0;

export async function waitForQQSlot() {
  const now = Date.now();
  const slot = Math.max(now, nextReadAt);
  nextReadAt = slot + 275;
  if (slot > now) await new Promise(resolve => setTimeout(resolve, slot - now));
}
