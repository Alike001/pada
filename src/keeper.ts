import { createHash, randomBytes } from "node:crypto";

/** The door for the people who may confirm a changed rule page. WorkOS checks who they are. */
export type Door = { start(): { to: string; state: string; verifier: string }; who(code: string, verifier: string): Promise<string> };
/** `ids` are the WorkOS users allowed to confirm. Anyone may sign in, but only they count. */
export type Keepers = { door: Door; ids: string[] };

const AT = "https://api.workos.com/user_management";
const random = () => randomBytes(32).toString("base64url");

/** WorkOS AuthKit with PKCE: each sign-in proves itself with a one-time secret, so Pada holds no key. */
export function workos({ client, back, ask = fetch }: { client: string; back: string; ask?: (url: string, init?: RequestInit) => Promise<Response> }): Door {
  return {
    start() {
      const [state, verifier] = [random(), random()];
      const challenge = createHash("sha256").update(verifier).digest("base64url");
      const asked = new URLSearchParams({ response_type: "code", provider: "authkit", client_id: client, redirect_uri: back, state, code_challenge: challenge, code_challenge_method: "S256" });
      return { to: `${AT}/authorize?${asked}`, state, verifier };
    },
    /** Returns only the person's WorkOS number. Their name and email are never kept. */
    async who(code, verifier) {
      const response = await ask(`${AT}/authenticate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ grant_type: "authorization_code", client_id: client, code, code_verifier: verifier }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error(`WorkOS answered ${response.status}`);
      const id = ((await response.json()) as any).user?.id;
      if (typeof id !== "string" || !id) throw new Error("WorkOS named nobody");
      return id;
    },
  };
}

const HOUR = 3_600_000;
/** Who is signed in. It lives in memory only, for one hour. */
export function sessions(now: () => Date) {
  const open = new Map<string, { id: string; until: number }>();
  return {
    begin(id: string): string {
      for (const [token, s] of open) if (s.until <= now().getTime()) open.delete(token);
      const token = random();
      open.set(token, { id, until: now().getTime() + HOUR });
      return token;
    },
    find(token: string | undefined): string | undefined {
      const s = token ? open.get(token) : undefined;
      return s && s.until > now().getTime() ? s.id : undefined;
    },
    end: (token: string | undefined) => void open.delete(token ?? ""),
  };
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  return header?.split(/;\s*/).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);
}
