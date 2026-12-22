import { ArcElement, BarController, BarElement, CategoryScale, Chart, Filler, Legend, LinearScale, LineController, LineElement, PieController, PointElement, ScatterController, Tooltip, type ChartData } from 'chart.js';
import { TypesChartComponent } from './types-chart.html';

Chart.register(ArcElement, BarController, BarElement, CategoryScale, Filler, Legend, LinearScale, LineController, LineElement, PieController, PointElement, ScatterController, Tooltip);

const COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];

export class TypesChart extends TypesChartComponent {
  #chart?: Chart;

  connected() {
    const { kind } = this.props, color = getComputedStyle(this.root).color, stacked = kind === 'bar' || kind === 'area';
    const ticks = { color, minRotation: 0, maxRotation: 0, sampleSize: 4, maxTicksLimit: 6 };
    this.#chart = new Chart(this.refs.canvas, {
      type: kind === 'area' ? 'line' : kind as 'bar' | 'pie' | 'scatter',
      data: this.data(),
      options: {
        animation: false, maintainAspectRatio: false, color, normalized: true, ...(kind === 'scatter' && { parsing: false }),
        interaction: stacked ? { mode: 'index', intersect: false } : { mode: 'nearest', intersect: false },
        plugins: { legend: { display: kind !== 'scatter', align: 'start' } },
        ...(kind !== 'pie' && { scales: { x: { stacked, grid: { display: !stacked }, ticks }, y: { stacked, ticks } } }),
      },
    });
  }
  propsChanged() { if (!this.#chart) return; this.#chart.data = this.data(); this.#chart.update('none'); }
  disconnected() { this.#chart?.destroy(); }

  data(): ChartData {
    const { rows, kind } = this.props, labels = rows.map((r) => r.t);
    if (kind === 'scatter') return { datasets: [{ data: rows.map((r) => ({ x: r.x, y: r.v })), backgroundColor: COLORS[0], pointRadius: 4, borderWidth: 0 }] };
    if (kind === 'pie') return { labels, datasets: [{ data: rows.map((r) => r.v), backgroundColor: COLORS }] };
    const fill = kind === 'area', style = (i: number) => ({ backgroundColor: COLORS[i], borderColor: '#fff', borderWidth: fill ? 1.5 : 0, pointRadius: 0 });
    return { labels, datasets: [{ label: 'v', data: rows.map((r) => r.v), fill: fill && 'origin', ...style(0) }, { label: 'w', data: rows.map((r) => r.w), fill: fill && '-1', ...style(1) }] };
  }
}
