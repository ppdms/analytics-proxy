const BEACON_JS = "https://static.cloudflareinsights.com/beacon.min.js";
const RUM_ENDPOINT = "https://cloudflareinsights.com/cdn-cgi/rum";
const MAX_BODY_SIZE = 64 * 1024; // 64 KB

export default {
	async fetch(request) {
		const url = new URL(request.url);

		// Serve the beacon script with rewritten send endpoint
		if (url.pathname === "/analytics/b.js" && request.method === "GET") {
			const resp = await fetch(BEACON_JS);
			let script = await resp.text();
			// Rewrite the hardcoded send URL so the browser sends RUM data back to the same origin
			script = script.replaceAll(
				"cloudflareinsights.com/cdn-cgi/rum",
				url.host + "/analytics/rum"
			);
			return new Response(script, {
				headers: {
					"Content-Type": "application/javascript",
					"Cache-Control": "public, max-age=3600",
				},
			});
		}

		// Proxy RUM data to Cloudflare
		if (url.pathname === "/analytics/rum" && request.method === "POST") {
			const body = await request.arrayBuffer();
			if (body.byteLength > MAX_BODY_SIZE) {
				return new Response("Payload too large", { status: 413 });
			}

			const headers = new Headers();
			headers.set("Content-Type", request.headers.get("Content-Type") || "application/json");
			// Forward headers Cloudflare's RUM endpoint expects
			for (const name of ["User-Agent", "Referer", "Origin"]) {
				const val = request.headers.get(name);
				if (val) headers.set(name, val);
			}

			const cfResp = await fetch(RUM_ENDPOINT, {
				method: "POST",
				headers,
				body,
			});
			return new Response(cfResp.body, { status: cfResp.status });
		}

		return new Response("Not found", { status: 404 });
	},
};
