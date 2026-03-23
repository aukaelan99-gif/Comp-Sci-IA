import * as d3 from "d3";

export const drawSupplyDemand = (
  svgNode: SVGSVGElement,
  values: Record<string, number | string>
): void => {
  const width = 760;
  const height = 440;
  const margin = { top: 26, right: 22, bottom: 46, left: 56 };

  const svg = d3.select(svgNode);
  svg.selectAll("*").remove();
  svg.attr("viewBox", `0 0 ${width} ${height}`);

  const x = d3.scaleLinear().domain([0, 100]).range([margin.left, width - margin.right]);
  const y = d3.scaleLinear().domain([0, 100]).range([height - margin.bottom, margin.top]);

  const taxRate = Number(values.taxRate ?? 0);
  const demandShift = Number(values.demandShift ?? 0);
  const elasticity = values.demandElasticity === "inelastic" ? 0.35 : 0.75;

  const demand = d3.range(0, 101).map((q) => ({ q, p: 92 - elasticity * q + demandShift }));
  const supply = d3.range(0, 101).map((q) => ({ q, p: 12 + 0.5 * q }));
  const taxedSupply = d3.range(0, 101).map((q) => ({ q, p: 12 + 0.5 * q + taxRate }));

  const line = d3
    .line<{ q: number; p: number }>()
    .x((d) => x(d.q))
    .y((d) => y(d.p));

  const chart = svg.append("g");
  chart.append("g").attr("transform", `translate(0,${height - margin.bottom})`).call(d3.axisBottom(x));
  chart.append("g").attr("transform", `translate(${margin.left},0)`).call(d3.axisLeft(y));

  chart.append("path").datum(demand).attr("d", line).attr("fill", "none").attr("stroke", "#2d6a4f").attr("stroke-width", 3);
  chart.append("path").datum(supply).attr("d", line).attr("fill", "none").attr("stroke", "#355070").attr("stroke-width", 3);
  if (taxRate > 0) {
    chart
      .append("path")
      .datum(taxedSupply)
      .attr("d", line)
      .attr("fill", "none")
      .attr("stroke", "#bc3908")
      .attr("stroke-width", 3)
      .attr("stroke-dasharray", "8 6");
  }

  chart.append("text").attr("x", width - 78).attr("y", height - 10).attr("fill", "#24353a").text("Quantity");
  chart.append("text").attr("x", 12).attr("y", 18).attr("fill", "#24353a").text("Price");
  chart.append("text").attr("x", width - 170).attr("y", 30).attr("fill", "#2d6a4f").text("Demand");
  chart.append("text").attr("x", width - 170).attr("y", 52).attr("fill", "#355070").text("Supply");
  if (taxRate > 0) {
    chart.append("text").attr("x", width - 170).attr("y", 74).attr("fill", "#bc3908").text("Supply + Tax");
  }
};