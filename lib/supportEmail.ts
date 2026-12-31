import { NextResponse } from 'next/server';
import { bindings, onCloudflare } from './cloudflare';
import { SITE_HOST } from './site';
import { SUPPORT_EMAIL } from './support';

type Email = { send(m: { from: { email: string; name: string }; to: string; subject: string; text: string }): Promise<unknown> };

/** The version of the app a message came from. */
export const appVersion = () => process.env.COMMIT_SHA?.slice(0, 7) ?? 'local';

/**
 * Emails support through Cloudflare (`send_email` in wrangler.jsonc), which is free to a verified address of our own.
 * The recipient is fixed here. `route` names the caller in the logs. Returns the route's response.
 */
export async function emailSupport(route: string, message: { subject: string; text: string }): Promise<NextResponse> {
  if (!onCloudflare()) {
    console.error(`${route}: emails are only sent from Cloudflare`);
    return NextResponse.json({ error: 'Email is not set up.' }, { status: 503 });
  }
  try {
    const { EMAIL } = await bindings<{ EMAIL: Email }>();
    await EMAIL.send({ from: { email: `reports@${SITE_HOST}`, name: 'Catechesis' }, to: SUPPORT_EMAIL, ...message });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(`${route}: sending failed:`, err);
    return NextResponse.json({ error: 'Could not send.' }, { status: 502 });
  }
}
