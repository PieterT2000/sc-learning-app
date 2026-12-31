import { bindings } from './cloudflare';
import { SITE_HOST } from './site';
import { SUPPORT_EMAIL } from './support';

type Email = { send(m: { from: { email: string; name: string }; to: string; subject: string; text: string }): Promise<unknown> };

/** Emails our own support address, the only one allowed (`send_email` in wrangler.jsonc). Only on Cloudflare. */
export async function emailSupport(message: { subject: string; text: string }): Promise<void> {
  const { EMAIL } = await bindings<{ EMAIL: Email }>();
  await EMAIL.send({ from: { email: `reports@${SITE_HOST}`, name: 'Catechesis' }, to: SUPPORT_EMAIL, ...message });
}
