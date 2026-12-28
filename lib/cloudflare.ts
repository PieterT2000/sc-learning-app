/** True when running on Cloudflare, false in `next dev` or on another host. */
export const onCloudflare = () => globalThis.navigator?.userAgent === 'Cloudflare-Workers';

/** The rate limiters and email sender set up in wrangler.jsonc. Only on Cloudflare. */
export async function bindings<T>(): Promise<T> {
  const { getCloudflareContext } = await import('@opennextjs/cloudflare');
  return getCloudflareContext().env as unknown as T;
}
