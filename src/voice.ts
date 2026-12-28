/** Turns a recording into words. */
export type Hear = (sound: Uint8Array<ArrayBuffer>, type: string) => Promise<string>;

/** Deepgram, through Fly's connector, which adds the sign-in. It is asked not to use the recording for training. */
export function deepgram(gateway: () => string): Hear {
  return async (sound, type) => {
    const asked = new URLSearchParams({ model: "nova-3", language: "en", smart_format: "true", mip_opt_out: "true" });
    const response = await fetch(`${gateway().replace(/\/$/, "")}/v1/listen?${asked}`, { method: "POST", headers: { "content-type": type }, body: new Blob([sound]), signal: AbortSignal.timeout(25_000) });
    if (!response.ok) throw new Error(`Deepgram answered ${response.status}`);
    const body = (await response.json()) as any;
    return String(body.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? "").trim();
  };
}
