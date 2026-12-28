import type { Vault } from "./proof.ts";

const FOLDER = "Pada proof";

/** Keeps locked files in Box. Fly's connector adds the sign-in, so Pada never holds it. */
export function box(gateway: () => string): Vault {
  const call = async (path: string, init: RequestInit = {}, fine: number[] = []) => {
    const response = await fetch(gateway().replace(/\/$/, "") + path, { ...init, signal: AbortSignal.timeout(15_000) });
    if (!response.ok && !fine.includes(response.status)) throw new Error(`Box answered ${response.status}`);
    return response;
  };
  let folder: string | undefined;
  const findFolder = async () => {
    const response = await call("/2.0/folders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: FOLDER, parent: { id: "0" } }) }, [409]);
    const body = (await response.json()) as any;
    // 409 means the folder is already there, and Box says which one it is.
    return response.status === 409 ? [body.context_info.conflicts].flat()[0].id : body.id;
  };
  return {
    async save(name, bytes) {
      folder ??= String(await findFolder());
      const form = new FormData();
      form.append("attributes", JSON.stringify({ name, parent: { id: folder } }));
      form.append("file", new Blob([bytes]), name);
      const body = (await (await call("/upload/files/content", { method: "POST", body: form })).json()) as any;
      return String(body.entries[0].id);
    },
    async read(id) {
      return new Uint8Array(await (await call(`/2.0/files/${encodeURIComponent(id)}/content`)).arrayBuffer());
    },
  };
}
