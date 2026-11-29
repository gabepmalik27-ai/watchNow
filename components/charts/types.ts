/** One mark in a chart: a bar or a column. */
export type ChartDatum = {
  key: string;
  /** Category name shown on the axis, e.g. "Drama" or "4.5". */
  label: string;
  value: number;
  /** The value as displayed at the bar tip, in the table and the tooltip, e.g. "4.3". */
  valueText: string;
  /** Secondary tooltip / table line, e.g. "from 7 ratings". */
  detail: string;
  /** Bar color; defaults to --electric. Never the only cue: the label names the bar. */
  color?: string;
  /** Small muted line under the label, e.g. "Best: Interstellar 10/10". */
  note?: string;
};
