import { Chart, Decimation, LinearScale, LineController, LineElement, PointElement, Tooltip } from 'chart.js';
import { TunedChartComponent } from './tuned-chart.html';

Chart.register(Decimation, LinearScale, LineController, LineElement, PointElement, Tooltip);

export class TunedChart extends TunedChartComponent {
  #chart?: Chart<'line'>;

  connected() {
    const color = getComputedStyle(this.root).color, title = (i: number) => this.props.rows[i]?.t ?? '';
    this.#chart = new Chart(this.refs.canvas, {
      type: 'line',
      data: { datasets: [{ label: 'v', data: this.points(), borderColor: '#257de0', backgroundColor: '#257de0', borderWidth: 2, pointRadius: 0 }] },
      options: {
        animation: false, maintainAspectRatio: false, color,
        // points in Chart.js's own format, sorted, with no gaps
        parsing: false, normalized: true, spanGaps: true,
        interaction: { mode: 'index', intersect: false },
        plugins: { decimation: { enabled: true, algorithm: 'min-max' }, tooltip: { callbacks: { title: ([p]) => (p ? title(p.parsed.x!) : '') } } },
        scales: {
          // decimation needs a linear axis; its ends are known, and its labels are neither rotated nor all measured
          x: { type: 'linear', min: 0, max: this.props.rows.length - 1, grid: { display: false }, ticks: { color, minRotation: 0, maxRotation: 0, sampleSize: 4, maxTicksLimit: 8, callback: (v) => title(Number(v)) } },
          y: { beginAtZero: true, ticks: { color, minRotation: 0, maxRotation: 0, sampleSize: 4, maxTicksLimit: 6 } },
        },
      },
    });
  }

  propsChanged() {
    const c = this.#chart;
    if (!c) return;
    c.data.datasets[0]!.data = this.points();
    c.options.scales!.x!.max = this.props.rows.length - 1;
    c.update('none');
  }

  disconnected() { this.#chart?.destroy(); }

  points() { return this.props.rows.map((r, x) => ({ x, y: r.v })); }
}
