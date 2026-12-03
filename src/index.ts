import { handleDashboard } from "./dashboard/handler";
import { handleIngestion } from "./ingestion/handler";

export default {
	fetch(request, env, ctx) {
		const url = new URL(request.url);
		if (url.pathname === "/telemetry") {
			return handleIngestion(request, env.DB).then((response) => {
				response.headers.set("Cross-Origin-Resource-Policy", "cross-origin");
				return response;
			});
		}
		if (url.pathname === "/dashboard" || url.pathname.startsWith("/dashboard/")) {
			return handleDashboard(request, env, ctx, url);
		}
		if (url.pathname === "/" && request.method === "GET") {
			return new Response(`Hello ${env.WORLD}!`);
		}
		return new Response("Not found", { status: 404 });
	},
} satisfies ExportedHandler<Env>;
