const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "169.254.169.254", // Cloud metadata endpoint
  "metadata.google.internal",
]);

function isPrivateIpv4(hostname: string): boolean {
  const parts = hostname.split(".").map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

/**
 * Validates external URLs (dashboard links, repository URLs, REST endpoints)
 * to prevent XSS (javascript:, data:) and SSRF (private/loopback/metadata IPs).
 */
export function validateSafeExternalUrl(
  rawUrl: string,
  options: { requireHttps?: boolean } = {}
): { valid: true; url: string } | { valid: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: "URL cannot be empty." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: "Invalid URL format." };
  }

  const allowedProtocols = options.requireHttps ? ["https:"] : ["https:", "http:"];
  if (!allowedProtocols.includes(parsed.protocol)) {
    return {
      valid: false,
      error: options.requireHttps
        ? "Only HTTPS URLs are permitted for external API integrations."
        : "Only HTTP and HTTPS protocols are permitted.",
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith(".local") || hostname.endsWith(".internal")) {
    return { valid: false, error: "Internal or loopback hostnames are not permitted." };
  }

  if (isPrivateIpv4(hostname)) {
    return { valid: false, error: "Private IPv4 ranges are not permitted." };
  }

  return { valid: true, url: parsed.toString() };
}
