/** Turns a recording into words. */
export type Hear = (sound: Uint8Array<ArrayBuffer>, type: string) => Promise<string>;

/** Turns Pada's own answer into sound, as an MP3. */
export type Say = (text: string) => Promise<Uint8Array<ArrayBuffer>>;

/** Deepgram has no Nigerian voice yet. This one is British, warm and slow enough to follow. */
export function deepgramVoice(gateway: () => string): Say {
  return async (text) => {
    const asked = new URLSearchParams({ model: "aura-2-draco-en", encoding: "mp3", bit_rate: "32000", mip_opt_out: "true" });
    const response = await fetch(`${gateway().replace(/\/$/, "")}/v1/speak?${asked}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(12_000) });
    if (!response.ok) throw new Error(`Deepgram answered ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  };
}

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
