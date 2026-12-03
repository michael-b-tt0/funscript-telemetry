/* global Chart, document */

const { daily, tools } = JSON.parse(document.querySelector("#chart-data").textContent);

Chart.defaults.color = "#536371";
Chart.defaults.borderColor = "#dfe8e8";
Chart.defaults.font.family = 'system-ui, "Segoe UI", sans-serif';

const activityCanvas = document.querySelector("#activity");
if (activityCanvas) {
	new Chart(activityCanvas, {
		type: "line",
		data: {
			labels: daily.map((day) => day.label),
			datasets: [
				{
					label: "Events",
					data: daily.map((day) => day.events),
					borderColor: "#087f75",
					backgroundColor: "#087f7520",
					fill: true,
				},
				{
					label: "Errors",
					data: daily.map((day) => day.errors),
					borderColor: "#a64c23",
					backgroundColor: "#a64c23",
				},
			],
		},
		options: {
			maintainAspectRatio: false,
			animation: false,
			interaction: { mode: "index", intersect: false },
			elements: { point: { radius: 2 }, line: { borderWidth: 2 } },
			plugins: { legend: { align: "start", labels: { usePointStyle: true } } },
			scales: {
				x: { ticks: { maxTicksLimit: 7, maxRotation: 0 }, grid: { display: false } },
				y: { beginAtZero: true, ticks: { precision: 0 } },
			},
		},
	});
}

const toolsCanvas = document.querySelector("#tools");
if (toolsCanvas) {
	new Chart(toolsCanvas, {
		type: "bar",
		data: {
			labels: tools.map((tool) => tool.tool_id.replaceAll("_", " ")),
			datasets: [
				{
					label: "Runs",
					data: tools.map((tool) => tool.runs),
					backgroundColor: "#087f75",
					borderRadius: 4,
					maxBarThickness: 22,
				},
			],
		},
		options: {
			indexAxis: "y",
			maintainAspectRatio: false,
			animation: false,
			plugins: { legend: { display: false } },
			scales: {
				x: { beginAtZero: true, ticks: { precision: 0 } },
				y: { grid: { display: false } },
			},
		},
	});
}
