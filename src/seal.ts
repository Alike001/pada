type Bytes = Uint8Array<ArrayBuffer>;

/** The lock for one picture. It takes both the private link and the half key that Pada keeps. */
async function lock(link: string, salt: Bytes): Promise<CryptoKey> {
  const secret = await crypto.subtle.importKey("raw", new TextEncoder().encode(link), "HKDF", false, ["deriveKey"]);
  const info = new TextEncoder().encode("pada proof 1");
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt, info }, secret, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export const toText = (bytes: Bytes) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
export const toBytes = (text: string): Bytes => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));

/** Locks a picture in the browser, before it leaves the device. */
export async function seal(link: string, picture: Bytes): Promise<{ salt: string; sealed: Bytes }> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const hidden = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await lock(link, salt), picture));
  const sealed = new Uint8Array(iv.length + hidden.length);
  sealed.set(iv);
  sealed.set(hidden, iv.length);
  return { salt: toText(salt), sealed };
}

/** Opens a picture again. Fails if the link, the half key or a single byte is different. */
export async function open(link: string, salt: string, sealed: Bytes): Promise<Bytes> {
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: sealed.slice(0, 12) }, await lock(link, toBytes(salt)), sealed.slice(12)));
}
