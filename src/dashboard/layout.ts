export function renderDashboardPage(
	title: string,
	page: "overview" | "batches",
	content: string,
	includeCharts = false,
): string {
	const current = ' aria-current="page"';
	return `<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width,initial-scale=1">
	<title>${title} | Funscript Modifier</title>
	<link rel="stylesheet" href="/dashboard/styles.css">
	${includeCharts ? '<script src="/dashboard/charts.js" defer></script>' : ""}
</head>
<body>
	<main>
		<nav class="dashboard-nav" aria-label="Dashboard pages">
			<a href="/dashboard"${page === "overview" ? current : ""}>Overview</a>
			<a href="/dashboard/batches"${page === "batches" ? current : ""}>Recent batches</a>
		</nav>
		${content}
	</main>
</body>
</html>`;
}
