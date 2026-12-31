/**
 * Checks the token Cloudflare Access adds to each request it lets through to the review page (docs/deployment.md).
 * Access stops strangers before the page loads; this stops them if Access is ever turned off or missed an address.
 */
export interface AccessSetup {
  /** https://<team>.cloudflareaccess.com */
  team: string | undefined;
  /** The Access application's audience tag. */
  aud: string | undefined;
}

type Key = JsonWebKey & { kid: string };
const bytes = (part: string) => Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const json = (part: string) => JSON.parse(new TextDecoder().decode(bytes(part)));

const fetchKeys = async (team: string): Promise<Key[]> => (await (await fetch(`${team}/cdn-cgi/access/certs`)).json()).keys;

/** The email address of whoever signed in, or null if the token isn't good, there is none, or Access isn't set up. */
export async function signedIn(token: string | null, { team, aud }: AccessSetup, now = Date.now(), keysOf = fetchKeys): Promise<string | null> {
  if (!team || !aud || !token) return null;
  try {
    const [head, body, signature] = token.split('.');
    const { alg, kid } = json(head);
    const jwk = alg === 'RS256' && (await keysOf(team)).find((k) => k.kid === kid);
    if (!jwk) return null;
    const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
    const key = await crypto.subtle.importKey('jwk', jwk, algorithm, false, ['verify']);
    if (!(await crypto.subtle.verify(algorithm, key, bytes(signature), new TextEncoder().encode(`${head}.${body}`)))) return null;
    const claims = json(body);
    const good = claims.iss === team && [claims.aud].flat().includes(aud) && claims.exp * 1000 > now && (claims.nbf ?? 0) * 1000 <= now + 60_000;
    return good && typeof claims.email === 'string' ? claims.email : null;
  } catch (err) {
    console.error('access: could not check the token:', err);
    return null;
  }
}
