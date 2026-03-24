import * as d3 from "d3";

type Pt = { q: number; p: number };

export const drawAdAs = (svgNode: SVGSVGElement, values: Record<string, number | string>): void => {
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
    defs.append("clipPath").attr("id", "adas-clip")
      .append("rect").attr("x", margin.left).attr("y", margin.top)
      .attr("width", innerW).attr("height", innerH);
    chart = svg.append<SVGGElement>("g").attr("class", "chart");
    chart.append("g").attr("class", "x-axis").attr("transform", `translate(0,${height - margin.bottom})`);
    chart.append("g").attr("class", "y-axis").attr("transform", `translate(${margin.left},0)`);
    const clipped = chart.append("g").attr("clip-path", "url(#adas-clip)");
    clipped.append("path").attr("class", "ad-line").attr("fill", "none").attr("stroke", "#2d6a4f").attr("stroke-width", 3);
    clipped.append("path").attr("class", "sras-line").attr("fill", "none").attr("stroke", "#355070").attr("stroke-width", 3);
    clipped.append("line").attr("class", "lras-line").attr("stroke", "#bc3908").attr("stroke-width", 3).attr("stroke-dasharray", "8 6");
    chart.append("text").attr("x", width - 78).attr("y", height - 10).attr("fill", "#24353a").text("Real Output");
    chart.append("text").attr("x", 12).attr("y", 18).attr("fill", "#24353a").text("Price Level");
    chart.append("text").attr("x", width - 170).attr("y", 30).attr("fill", "#2d6a4f").text("AD");
    chart.append("text").attr("x", width - 170).attr("y", 52).attr("fill", "#355070").text("SRAS");
    chart.append("text").attr("x", width - 170).attr("y", 74).attr("fill", "#bc3908").text("LRAS");
  }

  const x = d3.scaleLinear().domain([0, 100]).range([margin.left, width - margin.right]);
  const y = d3.scaleLinear().domain([0, 100]).range([height - margin.bottom, margin.top]);

  const adShift = Number(values.adShift ?? 0);
  const srasShift = Number(values.srasShift ?? 0);
  const lrasX = 62;

  const ad: Pt[] = d3.range(0, 101).map((q) => ({ q, p: 90 - 0.6 * q + adShift }));
  const sras: Pt[] = d3.range(0, 101).map((q) => ({ q, p: 18 + 0.52 * q + srasShift }));
  const line = d3.line<Pt>().x((d) => x(d.q)).y((d) => y(d.p));

  chart.select<SVGGElement>(".x-axis").call(d3.axisBottom(x));
  chart.select<SVGGElement>(".y-axis").call(d3.axisLeft(y));
  svg.select(".ad-line").datum(ad).attr("d", line);
  svg.select(".sras-line").datum(sras).attr("d", line);
  svg.select(".lras-line")
    .attr("x1", x(lrasX)).attr("x2", x(lrasX)).attr("y1", y(0)).attr("y2", y(100));
};