import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { UplotChartComponent } from './uplot-chart.html';

const COLORS = ['#257de0', '#f47230'];

export class UplotChart extends UplotChartComponent {
  #chart?: uPlot;

  connected() {
    const { y, kind } = this.props, box = this.refs.box, color = getComputedStyle(this.root).color, axis = { stroke: color, grid: { stroke: '#8884', width: 1 } };
    this.#chart = new uPlot({
      width: box.clientWidth, height: 240, legend: { show: y.length > 1 },
      scales: {
        x: { time: false, ...(kind === 'bar' && { range: (_: uPlot, first: number, last: number) => [first - 0.5, last + 0.5] as [number, number] }) },
        y: { range: (_, min, max) => uPlot.rangeNum(Math.min(0, min ?? 0), max ?? 1, { min: { pad: 0, soft: 0, mode: 1 }, max: { pad: 0.1, soft: 0, mode: 1 } }) },
      },
      axes: [{ ...axis, grid: { show: false }, values: (_, at) => at.map((i) => (Number.isInteger(i) ? this.name(i) : '')) }, axis],
      series: [{}, ...y.map((label, k) => ({ label, stroke: COLORS[k], width: 2, points: { show: false }, ...(kind === 'bar' && { fill: COLORS[k], paths: uPlot.paths.bars!({ size: [0.7] }) }) }))],
    }, this.data(), box);
  }
  propsChanged() { this.#chart?.setData(this.data()); }
  disconnected() { this.#chart?.destroy(); }

  name(i: number) { return String((this.props.rows[i] as Record<string, unknown> | undefined)?.[this.props.x] ?? ''); }
  data(): uPlot.AlignedData {
    const { rows, y } = this.props;
    return [rows.map((_, i) => i), ...y.map((k) => rows.map((r) => (r as Record<string, number>)[k]!))];
  }
}
