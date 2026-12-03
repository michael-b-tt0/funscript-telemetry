import { applyD1Migrations, createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeAll, beforeEach, expect, it } from "vite-plus/test";
import worker from "../src/index";
import schema from "../telemetry.schema.json";

const dashboardUrl = "https://example.com/dashboard";
const audience = "test-dashboard";

function accessContext(aud: string): ExecutionContext {
	return {
		...createExecutionContext(),
		access: { aud, getIdentity: async () => undefined },
	};
}

beforeAll(async () => {
	await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});

beforeEach(async () => {
	await env.DB.prepare("DELETE FROM telemetry_batches").run();
});

it("rejects dashboard and asset requests without the expected Access context", async () => {
	const ctx = createExecutionContext();
	const config = { ...env, CF_ACCESS_AUD: audience };
	for (const path of ["", "/batches", "/charts.js", "/styles.css"]) {
		const response = await worker.fetch(new Request(dashboardUrl + path), config, ctx);
		expect(response.status).toBe(403);
		expect(response.headers.get("Cache-Control")).toBe("private, no-store");
	}
	const headerOnly = await worker.fetch(
		new Request(dashboardUrl, { headers: { "Cf-Access-Jwt-Assertion": "header-only" } }),
		config,
		ctx,
	);
	expect(headerOnly.status).toBe(403);
	expect(
		(await worker.fetch(new Request(dashboardUrl), config, accessContext("other-app"))).status,
	).toBe(403);
	expect(
		(
			await worker.fetch(
				new Request(dashboardUrl),
				{ ...config, CF_ACCESS_AUD: " " },
				accessContext(audience),
			)
		).status,
	).toBe(403);
});

it("serves D1 aggregates and charts when native Access supplies the expected audience", async () => {
	const ctx = createExecutionContext();
	const config = { ...env, CF_ACCESS_AUD: audience };
	const authenticated = accessContext(audience);
	const visit = (url: string) => worker.fetch(new Request(url), config, authenticated);

	const empty = await visit(dashboardUrl);
	expect(empty.status).toBe(200);
	expect(await empty.text()).toContain("No telemetry received in this period");

	const example = schema.examples[1];
	const pageLoadId = crypto.randomUUID();
	const time = Date.now() - 2 * 60 * 60 * 1000;
	const occurredAt = new Date(time).toISOString();
	const batch = {
		...example,
		pageLoadId,
		sentAt: occurredAt,
		events: [
			{ ...example.events[0], occurredAt },
			{ ...example.events[1], occurredAt, fileName: "private.funscript" },
			{ ...schema.examples[2].events[0], occurredAt, message: "private diagnostic" },
			{ type: "startup_attempt", occurredAt, eventId: crypto.randomUUID() },
			{ type: "startup_success", occurredAt, eventId: crypto.randomUUID() },
		],
	};
	const ingested = await worker.fetch(
		new Request("https://example.com/telemetry", { method: "POST", body: JSON.stringify(batch) }),
		config,
		ctx,
	);
	expect(ingested.status).toBe(204);
	await env.DB.prepare("UPDATE telemetry_batches SET received_at_ms = ? WHERE page_load_id = ?")
		.bind(time, pageLoadId)
		.run();
	const dashboard = await visit(`${dashboardUrl}?days=30`);
	expect(dashboard.status).toBe(200);
	expect(dashboard.headers.get("Cache-Control")).toBe("private, no-store");
	expect(dashboard.headers.get("Content-Security-Policy")).toContain("script-src 'self'");
	const html = await dashboard.text();
	expect(html).toContain('href="/dashboard/batches">Recent batches');
	expect(html).toContain('aria-current="page">30 days');
	expect(html).toContain("<dt>Events received</dt><dd><strong>5</strong>");
	expect(html).toContain("<dt>Startup success</dt><dd><strong>100%</strong>");
	expect(html).toContain('"tools":[{"tool_id":"offset","runs":1}]');
	expect(html).not.toContain("private.funscript");
	expect(html).not.toContain("private diagnostic");
	const charts = await visit(`${dashboardUrl}/charts.js`);
	expect(charts.headers.get("Content-Type")).toContain("text/javascript");
	expect(await charts.text()).toContain("new Chart(activityCanvas");
	const stylesheet = await visit(`${dashboardUrl}/styles.css`);
	expect(stylesheet.headers.get("Content-Type")).toContain("text/css");
});

it("lists the newest 25 batches with their events in capture order and escaped details", async () => {
	const config = { ...env, CF_ACCESS_AUD: audience };
	const visit = () =>
		worker.fetch(new Request(`${dashboardUrl}/batches`), config, accessContext(audience));
	const empty = await visit();
	expect(empty.status).toBe(200);
	expect(await empty.text()).toContain("No telemetry batches have been received.");

	const ctx = createExecutionContext();
	const example = schema.examples[1];
	const pageIds = Array.from({ length: 26 }, () => crypto.randomUUID());
	const dangerousText = "<img src=x onerror=alert(1)> & details";
	for (const pageLoadId of pageIds) {
		const events = [
			{ ...example.events[1], eventId: crypto.randomUUID(), fileName: "<clip>&.funscript" },
			{ ...example.events[0], eventId: crypto.randomUUID() },
			{ ...schema.examples[2].events[0], eventId: crypto.randomUUID(), message: dangerousText },
		];
		const response = await worker.fetch(
			new Request("https://example.com/telemetry", {
				method: "POST",
				body: JSON.stringify({ ...example, pageLoadId, events }),
			}),
			config,
			ctx,
		);
		expect(response.status).toBe(204);
	}
	const setReceipt = env.DB.prepare(
		"UPDATE telemetry_batches SET received_at_ms = ? WHERE page_load_id = ?",
	);
	await env.DB.batch(pageIds.map((id, index) => setReceipt.bind(1_800_000_000_000 + index, id)));
	await env.DB.prepare(
		"UPDATE telemetry_batches SET country = 'GB', continent = 'EU', region = 'England' WHERE page_load_id = ?",
	)
		.bind(pageIds[25])
		.run();

	const response = await visit();
	expect(response.status).toBe(200);
	expect(response.headers.get("Cache-Control")).toBe("private, no-store");
	const html = await response.text();
	expect(html).toContain('href="/dashboard/batches" aria-current="page"');
	const rows = [...html.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)][0][1]
		.split("</tr>")
		.filter(Boolean);
	expect(rows).toHaveLength(25);
	expect(rows[0]).toContain(pageIds[25]);
	expect(rows.at(-1)).toContain(pageIds[1]);
	expect(html).not.toContain(pageIds[0]);
	expect(rows[0]).toContain("England · GB · EU");
	expect(rows[0]).toContain("<summary>3 events</summary>");
	expect(rows[0].indexOf("script download")).toBeLessThan(rows[0].indexOf("tool run"));
	expect(rows[0]).toContain("&lt;clip&gt;&amp;.funscript");
	expect(rows[0]).toContain("&lt;img src=x onerror=alert(1)&gt; &amp; details");
	expect(html).not.toContain(dangerousText);
});
