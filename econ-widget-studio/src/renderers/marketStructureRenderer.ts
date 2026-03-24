import * as d3 from "d3";

type Pt = { q: number; p: number };

export const drawMarketStructure = (
  svgNode: SVGSVGElement,
  values: Record<string, number | string>
): void => {
  const width = 760;
  const height = 440;
  const margin = { top: 26, right: 22, bottom: 46, left: 56 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = d3.select(svgNode);
  svg.attr("viewBox", `0 0 ${width} ${height}`);

  let chart = svg.select<SVGGElement>(".chart");
  if (chart.empty()) {
    svg.selectAll("*").remove();
    const defs = svg.append("defs");
    defs.append("clipPath").attr("id", "ms-clip")
      .append("rect").attr("x", margin.left).attr("y", margin.top)
      .attr("width", innerW).attr("height", innerH);
    chart = svg.append<SVGGElement>("g").attr("class", "chart");
    chart.append("g").attr("class", "x-axis").attr("transform", `translate(0,${height - margin.bottom})`);
    chart.append("g").attr("class", "y-axis").attr("transform", `translate(${margin.left},0)`);
    const clipped = chart.append("g").attr("clip-path", "url(#ms-clip)");
    clipped.append("path").attr("class", "ar-line").attr("fill", "none").attr("stroke", "#2d6a4f").attr("stroke-width", 3);
    clipped.append("path").attr("class", "mr-line").attr("fill", "none").attr("stroke", "#355070").attr("stroke-width", 3);
    clipped.append("path").attr("class", "mc-line").attr("fill", "none").attr("stroke", "#8a5a44").attr("stroke-width", 3);
    clipped.append("line").attr("class", "price-line").attr("stroke", "#bc3908").attr("stroke-width", 3).attr("stroke-dasharray", "7 5");
    chart.append("text").attr("x", width - 78).attr("y", height - 10).attr("fill", "#24353a").text("Quantity");
    chart.append("text").attr("x", 12).attr("y", 18).attr("fill", "#24353a").text("Price / Cost");
    chart.append("text").attr("x", width - 170).attr("y", 30).attr("fill", "#2d6a4f").text("AR");
    chart.append("text").attr("x", width - 170).attr("y", 52).attr("fill", "#355070").text("MR");
    chart.append("text").attr("x", width - 170).attr("y", 74).attr("fill", "#8a5a44").text("MC");
    chart.append("text").attr("x", width - 170).attr("y", 96).attr("fill", "#bc3908").text("Price");
  }

  const x = d3.scaleLinear().domain([0, 100]).range([margin.left, width - margin.right]);
  const y = d3.scaleLinear().domain([0, 100]).range([height - margin.bottom, margin.top]);

  const markup = Number(values.markup ?? 15);
  const price = 52 + markup * 0.5;

  const ar: Pt[] = d3.range(0, 101).map((q) => ({ q, p: 88 - 0.55 * q }));
  const mr: Pt[] = d3.range(0, 101).map((q) => ({ q, p: 88 - 1.05 * q }));
  const mc: Pt[] = d3.range(0, 101).map((q) => ({ q, p: 16 + 0.62 * q }));
  const line = d3.line<Pt>().x((d) => x(d.q)).y((d) => y(d.p));

  chart.select<SVGGElement>(".x-axis").call(d3.axisBottom(x));
  chart.select<SVGGElement>(".y-axis").call(d3.axisLeft(y));
  svg.select(".ar-line").datum(ar).attr("d", line);
  svg.select(".mr-line").datum(mr).attr("d", line);
  svg.select(".mc-line").datum(mc).attr("d", line);
  svg.select(".price-line")
    .attr("x1", x(20)).attr("x2", x(86)).attr("y1", y(price)).attr("y2", y(price));
};