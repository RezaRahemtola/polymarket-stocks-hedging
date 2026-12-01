// Container entrypoint: with GLUETUN_API_KEY set, the app shares gluetun's network
// namespace and must not start before the tunnel is up (Docker ignores compose
// depends_on when it restarts containers itself, e.g. after a reboot).
const apiKey = process.env.GLUETUN_API_KEY;
const controlUrl = process.env.GLUETUN_CONTROL_URL ?? "http://127.0.0.1:8000";

async function publicIp() {
  try {
    const res = await fetch(`${controlUrl}/v1/publicip/ip`, {
      headers: { "X-API-Key": apiKey },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    // Empty until gluetun is connected and has fetched its public IP
    const { public_ip } = await res.json();
    return public_ip || null;
  } catch {
    return null;
  }
}

if (apiKey) {
  const started = Date.now();
  let ip;
  let lastLog = 0;
  while (!(ip = await publicIp())) {
    if (Date.now() - lastLog >= 30_000) {
      lastLog = Date.now();
      console.log(
        `[start] Waiting for VPN (${Math.round((Date.now() - started) / 1000)}s)...`,
      );
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  console.log(`[start] VPN up, public IP ${ip}`);
}

await import("./server.js");
