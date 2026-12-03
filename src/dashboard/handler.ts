import chartJs from "../../node_modules/chart.js/dist/chart.umd.min.js?raw";
import { hasDashboardAccess } from "../auth/access";
import { getDashboardStats, getRecentBatches } from "../database/queries";
import { renderRecentBatches } from "./batches";
import chartCode from "./charts.js?raw";
import styles from "./styles.css?raw";
import { renderDashboard } from "./view";

const chartScript =
	chartJs.replace(/\n\/\/# sourceMappingURL=[^\n]*\s*$/, "") + "\n;\n" + chartCode;

const privateHeaders = {
	"Cache-Control": "private, no-store",
	"X-Content-Type-Options": "nosniff",
};

function dashboardHtml(html: string): Response {
	return new Response(html, {
		headers: {
			...privateHeaders,
			"Content-Type": "text/html; charset=utf-8",
			"Content-Security-Policy":
				"default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; frame-ancestors 'none'",
		},
	});
}

export async function handleDashboard(request: Request, env: Env, ctx: ExecutionContext, url: URL) {
	if (!hasDashboardAccess(ctx.access, env.CF_ACCESS_AUD)) {
		return new Response("Cloudflare Access authentication required", {
			status: 403,
			headers: privateHeaders,
		});
	}
	if (request.method !== "GET") {
		return new Response("Method not allowed", {
			status: 405,
			headers: { ...privateHeaders, Allow: "GET" },
		});
	}
	if (url.pathname === "/dashboard/charts.js") {
		return new Response(chartScript, {
			headers: { ...privateHeaders, "Content-Type": "text/javascript; charset=utf-8" },
		});
	}
	if (url.pathname === "/dashboard/styles.css") {
		return new Response(styles, {
			headers: { ...privateHeaders, "Content-Type": "text/css; charset=utf-8" },
		});
	}
	const batchesPage =
		url.pathname === "/dashboard/batches" || url.pathname === "/dashboard/batches/";
	if (!batchesPage && url.pathname !== "/dashboard" && url.pathname !== "/dashboard/") {
		return new Response("Not found", { status: 404, headers: privateHeaders });
	}

	try {
		if (batchesPage) {
			return dashboardHtml(renderRecentBatches(await getRecentBatches(env.DB)));
		}
		const days = url.searchParams.get("days") === "30" ? 30 : 7;
		const now = Date.now();
		const start = new Date(now);
		start.setUTCHours(0, 0, 0, 0);
		start.setUTCDate(start.getUTCDate() - days + 1);
		const stats = await getDashboardStats(env.DB, start.getTime(), now);
		return dashboardHtml(renderDashboard(stats, start, now, days));
	} catch {
		console.error("Dashboard database read failed");
		return new Response("Dashboard temporarily unavailable", {
			status: 503,
			headers: privateHeaders,
		});
	}
}
