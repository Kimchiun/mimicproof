import { after, before } from 'node:test';
import { startShop } from '../../examples/shop-web/server.ts';
import { App } from '../../src/core/engine.ts';
import { WebDriver } from '../../src/drivers/web.ts';

// Runs in the real Chrome.
const driver = new WebDriver({ channel: 'chrome' });
let shop: Awaited<ReturnType<typeof startShop>>;
before(async () => { shop = await startShop(0); });
after(async () => { await driver.close(); await shop.close(); });

export async function order(params: Record<string, string>, timeoutMs: number): Promise<void> {
  const app = new App(driver, { web: { url: shop.url } }, timeoutMs);
  await app.open({ reset: true, params });
  await app.type({ id: 'email' }, 'test@example.com');
  await app.type({ id: 'password' }, 'shop-pass-1', { secret: true });
  await app.tap({ id: 'login' });
  await app.expect({ visible: { role: 'heading', name: 'Products' } });
  await app.tap({ id: 'product_banana' });
  await app.expect({ visible: { id: 'price' }, text: '$4.50' });
  await app.tap({ id: 'order' });
  await app.type({ id: 'recipient' }, 'Alex Kim');
  await app.type({ id: 'address' }, '1 Main Street');
  await app.tap({ id: 'leave_at_door' });
  await app.expect({ visible: { id: 'leave_at_door' }, checked: true });
  await app.tap({ role: 'button', name: 'Pay' });
  await app.expect({ visible: { id: 'done' }, text: 'Your order is complete' });
}
