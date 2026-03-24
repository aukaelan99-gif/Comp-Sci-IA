import * as d3 from "d3";

type Pt = { q: number; p: number };

type InteractionMode = "none" | "move-demand" | "move-supply" | "rotate-demand" | "rotate-supply";
type DragState = {
  mode: InteractionMode;
};

const dragStateBySvg = new WeakMap<SVGSVGElement, DragState>();

const getDragState = (svgNode: SVGSVGElement): DragState => {
  const existing = dragStateBySvg.get(svgNode);
  if (existing) return existing;
  const initial: DragState = { mode: "none" };
  dragStateBySvg.set(svgNode, initial);
  return initial;
};

const ELASTICITY_MIN_ANGLE = 0.01;
const ELASTICITY_MAX_ANGLE = Math.PI / 2 - 0.01;

const elasticityToSlope = (elasticity: number): number => {
  const clamped = Math.max(0, Math.min(100, elasticity));
  const angle = ELASTICITY_MIN_ANGLE + (ELASTICITY_MAX_ANGLE - ELASTICITY_MIN_ANGLE) * (clamped / 100);
  return Math.tan(angle);
};

export const drawSupplyDemand = (
  svgNode: SVGSVGElement,
  values: Record<string, number | string>,
  onValuesChange?: (next: Record<string, number>) => void
): void => {
  const dragState = getDragState(svgNode);
  const width = 700;
  const height = 700;
  const margin = { top: 72, right: 64, bottom: 76, left: 76 };
  const innerSize = Math.min(width - margin.left - margin.right, height - margin.top - margin.bottom);
  const xStart = margin.left;
  const yEnd = margin.top + innerSize;

  const svg = d3.select(svgNode);
  svg.attr("viewBox", `0 0 ${width} ${height}`);

  let chart = svg.select<SVGGElement>(".chart");
  if (chart.empty()) {
    svg.selectAll("*").remove();
    const defs = svg.append("defs");
    defs.append("clipPath").attr("id", "sd-clip")
      .append("rect").attr("x", xStart).attr("y", margin.top)
      .attr("width", innerSize).attr("height", innerSize);
    chart = svg.append<SVGGElement>("g").attr("class", "chart");
    chart.append("g").attr("class", "x-axis").attr("transform", `translate(0,${yEnd})`);
    chart.append("g").attr("class", "y-axis").attr("transform", `translate(${xStart},0)`);
    const clipped = chart.append("g").attr("clip-path", "url(#sd-clip)");
    clipped.append("path").attr("class", "demand-hit").attr("fill", "none").attr("stroke", "transparent").attr("stroke-width", 18).style("pointer-events", "stroke");
    clipped.append("path").attr("class", "supply-hit").attr("fill", "none").attr("stroke", "transparent").attr("stroke-width", 18).style("pointer-events", "stroke");
    clipped.append("path").attr("class", "demand-line").attr("fill", "none").attr("stroke", "#2d6a4f").attr("stroke-width", 3);
    clipped.append("path").attr("class", "supply-line").attr("fill", "none").attr("stroke", "#355070").attr("stroke-width", 3);
    clipped.append("line").attr("class", "price-h").attr("stroke", "#7a8c92").attr("stroke-width", 1.5).attr("stroke-dasharray", "4 4");
    clipped.append("line").attr("class", "qd-v").attr("stroke", "#2d6a4f").attr("stroke-width", 1.5).attr("stroke-dasharray", "4 4");
    clipped.append("line").attr("class", "qs-v").attr("stroke", "#355070").attr("stroke-width", 1.5).attr("stroke-dasharray", "4 4");
    clipped.append("circle").attr("class", "qd-dot").attr("r", 5).attr("fill", "#2d6a4f");
    clipped.append("circle").attr("class", "qs-dot").attr("r", 5).attr("fill", "#355070");
    clipped.append("circle")
      .attr("class", "eq-handle")
      .attr("r", 7)
      .attr("fill", "#1d3557")
      .attr("stroke", "#f1faee")
      .attr("stroke-width", 1.5)
      .style("cursor", "default");
    clipped.append("circle").attr("class", "d-rot-handle").attr("r", 8).attr("fill", "#2d6a4f").attr("opacity", 0.95).attr("stroke", "#f1faee").attr("stroke-width", 1.4).style("cursor", "ns-resize");
    clipped.append("circle").attr("class", "s-rot-handle").attr("r", 8).attr("fill", "#355070").attr("opacity", 0.95).attr("stroke", "#f1faee").attr("stroke-width", 1.4).style("cursor", "ns-resize");
    clipped.append("circle").attr("class", "d-rot-hit").attr("r", 18).attr("fill", "transparent").style("pointer-events", "all").style("cursor", "ns-resize");
    clipped.append("circle").attr("class", "s-rot-hit").attr("r", 18).attr("fill", "transparent").style("pointer-events", "all").style("cursor", "ns-resize");
    clipped.append("circle").attr("class", "d-edge-grab").attr("r", 6).attr("fill", "#2d6a4f").attr("opacity", 0.9).attr("stroke", "#f1faee").attr("stroke-width", 1.1).style("cursor", "ns-resize");
    clipped.append("circle").attr("class", "s-edge-grab").attr("r", 6).attr("fill", "#355070").attr("opacity", 0.9).attr("stroke", "#f1faee").attr("stroke-width", 1.1).style("cursor", "ns-resize");
    clipped.append("text").attr("class", "qd-label").attr("fill", "#2d6a4f").style("font-size", "11px");
    clipped.append("text").attr("class", "qs-label").attr("fill", "#355070").style("font-size", "11px");
    clipped.append("line").attr("class", "policy-line").attr("stroke-width", 3).attr("stroke-dasharray", "8 5");
    clipped.append("text").attr("class", "policy-label").style("font-size", "12px");
    chart.append("text").attr("class", "p-label").attr("fill", "#7a8c92").style("font-size", "11px");
    chart.append("text").attr("class", "label-qty").attr("fill", "#24353a").text("Quantity");
    chart.append("text").attr("class", "label-price").attr("x", 12).attr("y", 18).attr("fill", "#24353a").text("Price");
    chart.append("text").attr("class", "legend-d").attr("fill", "#2d6a4f").text("Demand");
    chart.append("text").attr("class", "legend-s").attr("fill", "#355070").text("Supply");
  }

  const demandInterceptInput = Number(values.demandIntercept ?? 100);
  const demandElasticity = Number(values.demandSlope ?? 50);
  const demandSlope = elasticityToSlope(demandElasticity);
  const supplyInterceptInput = Number(values.supplyIntercept ?? 0);
  const supplyElasticity = Number(values.supplySlope ?? 50);
  const supplySlope = elasticityToSlope(supplyElasticity);
  const pricePolicy = String(values.pricePolicy ?? "none");
  const policyPrice = Number(values.policyPrice ?? 55);
  const quantityMax = Math.max(20, Number(values.quantityMax ?? 100));
  const priceMax = Math.max(20, Number(values.priceMax ?? 100));
  const tickInterval = Math.max(1, Number(values.tickInterval ?? 10));
  const curveQMin = quantityMax * 0.05;
  const curveQMax = quantityMax * 0.95;
  const minVisibleP = priceMax * 0.05;
  const maxVisibleP = priceMax * 0.95;
  const clampP = (p: number): number => Math.max(minVisibleP, Math.min(maxVisibleP, p));
  const demandIntercept = demandInterceptInput;
  const supplyIntercept = supplyInterceptInput;

  const x = d3.scaleLinear().domain([0, quantityMax]).range([xStart, xStart + innerSize]);
  const y = d3.scaleLinear().domain([0, priceMax]).range([yEnd, margin.top]);

  const xTicks = d3.range(0, quantityMax + tickInterval, tickInterval);
  const yTicks = d3.range(0, priceMax + tickInterval, tickInterval);

  chart.select<SVGGElement>(".x-axis").call(d3.axisBottom(x).tickValues(xTicks));
  chart.select<SVGGElement>(".y-axis").call(d3.axisLeft(y).tickValues(yTicks));

  const curveQs = d3.range(Math.ceil(curveQMin), Math.floor(curveQMax) + 1);
  const cutoffP = minVisibleP + 0.5;
  const demand: Pt[] = curveQs.map((q) => ({ q, p: demandIntercept - demandSlope * q }));
  const supply: Pt[] = curveQs.map((q) => ({ q, p: supplyIntercept + supplySlope * q }));
  const visibleLine = d3.line<Pt>()
    .defined((d) => d.p > cutoffP)
    .x((d) => x(d.q))
    .y((d) => y(d.p));
  const hitLine = d3.line<Pt>()
    .x((d) => x(d.q))
    .y((d) => y(Math.max(minVisibleP, Math.min(maxVisibleP, d.p))));

  const qEq = (demandIntercept - supplyIntercept) / (demandSlope + supplySlope);
  const pEq = demandIntercept - demandSlope * qEq;
  const visibleDemandPoints = demand.filter((pt) => pt.p > cutoffP && pt.p < maxVisibleP);
  const visibleSupplyPoints = supply.filter((pt) => pt.p > cutoffP && pt.p < maxVisibleP);
  const demandHandlePoint = visibleDemandPoints.length > 0
    ? visibleDemandPoints[visibleDemandPoints.length - 1]
    : { q: curveQMax, p: clampP(demandIntercept - demandSlope * curveQMax) };
  const supplyHandlePoint = visibleSupplyPoints.length > 0
    ? visibleSupplyPoints[visibleSupplyPoints.length - 1]
    : { q: curveQMax, p: clampP(supplyIntercept + supplySlope * curveQMax) };
  const demandFloorQ = (demandIntercept - minVisibleP) / demandSlope;
  const supplyFloorQ = (minVisibleP - supplyIntercept) / supplySlope;
  const demandHasFloorHit = demandFloorQ >= curveQMin && demandFloorQ <= curveQMax;
  const supplyHasFloorHit = supplyFloorQ >= curveQMin && supplyFloorQ <= curveQMax;

  svg.select(".demand-line").datum(demand).attr("d", visibleLine);
  svg.select(".supply-line").datum(supply).attr("d", visibleLine);
  svg.select(".demand-hit").datum(demand).attr("d", hitLine);
  svg.select(".supply-hit").datum(supply).attr("d", hitLine);

  // Price level guide lines
  const priceLevel = Number(values.priceLevel ?? 50);
  const qd = Math.max(0, (demandIntercept - priceLevel) / demandSlope);
  const qs = Math.max(0, (priceLevel - supplyIntercept) / supplySlope);

  svg.select(".price-h")
    .attr("x1", xStart + 12).attr("x2", x(Math.max(qd, qs)))
    .attr("y1", y(priceLevel)).attr("y2", y(priceLevel));
  svg.select(".qd-v")
    .attr("x1", x(qd)).attr("x2", x(qd)).attr("y1", yEnd - 12).attr("y2", y(priceLevel));
  svg.select(".qs-v")
    .attr("x1", x(qs)).attr("x2", x(qs)).attr("y1", yEnd - 12).attr("y2", y(priceLevel));
  svg.select(".qd-dot").attr("cx", x(qd)).attr("cy", y(priceLevel));
  svg.select(".qs-dot").attr("cx", x(qs)).attr("cy", y(priceLevel));
  svg.select(".eq-handle").attr("cx", x(qEq)).attr("cy", y(pEq));
  const demandHandleX = x(demandHandlePoint.q);
  const demandHandleY = y(clampP(demandHandlePoint.p));
  const supplyHandleX = x(supplyHandlePoint.q);
  const supplyHandleY = y(clampP(supplyHandlePoint.p));
  svg.select(".d-rot-handle").attr("cx", demandHandleX).attr("cy", demandHandleY);
  svg.select(".s-rot-handle").attr("cx", supplyHandleX).attr("cy", supplyHandleY);
  svg.select(".d-rot-hit").attr("cx", demandHandleX).attr("cy", demandHandleY);
  svg.select(".s-rot-hit").attr("cx", supplyHandleX).attr("cy", supplyHandleY);
  svg.select(".d-edge-grab")
    .attr("cx", x(Math.max(curveQMin, Math.min(curveQMax, demandFloorQ))))
    .attr("cy", y(minVisibleP))
    .attr("opacity", demandHasFloorHit ? 0.9 : 0);
  svg.select(".s-edge-grab")
    .attr("cx", x(Math.max(curveQMin, Math.min(curveQMax, supplyFloorQ))))
    .attr("cy", y(minVisibleP))
    .attr("opacity", supplyHasFloorHit ? 0.9 : 0);
  svg.select(".qd-label").attr("x", x(qd) + 8).attr("y", y(priceLevel) - 10)
    .text(`Qd = ${Math.round(qd)} (Quantity Demanded)`);
  svg.select(".qs-label").attr("x", x(qs) + 8).attr("y", y(priceLevel) + 18)
    .text(`Qs = ${Math.round(qs)} (Quantity Supplied)`);
  chart.select(".p-label").attr("x", 4).attr("y", y(priceLevel) + 4)
    .text(`P = ${Math.round(priceLevel)}`);

  const showPolicy = pricePolicy !== "none";
  const policyColor = pricePolicy === "ceiling" ? "#bc3908" : "#7f5539";
  svg.select(".policy-line")
    .attr("x1", xStart).attr("x2", xStart + innerSize)
    .attr("y1", y(policyPrice)).attr("y2", y(policyPrice))
    .attr("stroke", policyColor).attr("opacity", showPolicy ? 1 : 0);
  svg.select(".policy-label")
    .attr("x", xStart + 6).attr("y", y(policyPrice) - 8)
    .attr("fill", policyColor).attr("opacity", showPolicy ? 1 : 0)
    .text(pricePolicy === "ceiling" ? "Price Ceiling" : pricePolicy === "floor" ? "Price Floor" : "");

  chart.select(".label-qty").attr("x", xStart + innerSize - 16).attr("y", yEnd + 46);
  chart.select(".legend-d").attr("x", width - 154).attr("y", 34);
  chart.select(".legend-s").attr("x", width - 154).attr("y", 56);

  const demandLine = svg.select<SVGPathElement>(".demand-line");
  const supplyLine = svg.select<SVGPathElement>(".supply-line");
  const demandHit = svg.select<SVGPathElement>(".demand-hit");
  const supplyHit = svg.select<SVGPathElement>(".supply-hit");
  const demandHandle = svg.select<SVGCircleElement>(".d-rot-handle");
  const supplyHandle = svg.select<SVGCircleElement>(".s-rot-handle");
  const demandRotHit = svg.select<SVGCircleElement>(".d-rot-hit");
  const supplyRotHit = svg.select<SVGCircleElement>(".s-rot-hit");
  const demandEdgeGrab = svg.select<SVGCircleElement>(".d-edge-grab");
  const supplyEdgeGrab = svg.select<SVGCircleElement>(".s-edge-grab");
  const isRotating = dragState.mode === "rotate-demand" || dragState.mode === "rotate-supply";
  const isMoving = dragState.mode === "move-demand" || dragState.mode === "move-supply";
  demandLine.style("pointer-events", "none");
  supplyLine.style("pointer-events", "none");
  demandHit.style("pointer-events", isRotating ? "none" : "stroke");
  supplyHit.style("pointer-events", isRotating ? "none" : "stroke");
  demandEdgeGrab.style("pointer-events", isRotating ? "none" : "all");
  supplyEdgeGrab.style("pointer-events", isRotating ? "none" : "all");
  demandRotHit.style("pointer-events", isMoving ? "none" : "all");
  supplyRotHit.style("pointer-events", isMoving ? "none" : "all");
  demandHit.style("cursor", "grab");
  supplyHit.style("cursor", "grab");

  if (onValuesChange) {
    let demandStartIntercept = demandIntercept;
    let demandStartY = 0;
    let supplyStartIntercept = supplyIntercept;
    let supplyStartY = 0;
    let demandRotatePivotQ = qEq;
    let demandRotatePivotP = pEq;
    let supplyRotatePivotQ = qEq;
    let supplyRotatePivotP = pEq;
    let demandRotateStartElasticity = demandElasticity;
    let demandRotateStartY = 0;
    let supplyRotateStartElasticity = supplyElasticity;
    let supplyRotateStartY = 0;

    demandHit.call(
      d3.drag<SVGPathElement, unknown>()
        .on("start", function (event) {
          if (dragState.mode !== "none") return;
          dragState.mode = "move-demand";
          demandStartIntercept = demandIntercept;
          demandStartY = event.y;
          d3.select(this).style("cursor", "grabbing");
        })
        .on("drag", (event) => {
          if (dragState.mode !== "move-demand") return;
          const pPerPixel = priceMax / innerSize;
          const deltaP = -(event.y - demandStartY) * pPerPixel;
          const nextIntercept = demandStartIntercept + deltaP;
          const nextQEq = (nextIntercept - supplyIntercept) / (demandSlope + supplySlope);
          const nextPEq = nextIntercept - demandSlope * nextQEq;
          onValuesChange({ demandIntercept: Number(nextIntercept.toFixed(2)), priceLevel: Number(nextPEq.toFixed(2)) });
        })
        .on("end", function () {
          if (dragState.mode === "move-demand") dragState.mode = "none";
          d3.select(this).style("cursor", "grab");
        })
    );

    supplyHit.call(
      d3.drag<SVGPathElement, unknown>()
        .on("start", function (event) {
          if (dragState.mode !== "none") return;
          dragState.mode = "move-supply";
          supplyStartIntercept = supplyIntercept;
          supplyStartY = event.y;
          d3.select(this).style("cursor", "grabbing");
        })
        .on("drag", (event) => {
          if (dragState.mode !== "move-supply") return;
          const pPerPixel = priceMax / innerSize;
          const deltaP = -(event.y - supplyStartY) * pPerPixel;
          const nextIntercept = supplyStartIntercept + deltaP;
          const nextQEq = (demandIntercept - nextIntercept) / (demandSlope + supplySlope);
          const nextPEq = demandIntercept - demandSlope * nextQEq;
          onValuesChange({ supplyIntercept: Number(nextIntercept.toFixed(2)), priceLevel: Number(nextPEq.toFixed(2)) });
        })
        .on("end", function () {
          if (dragState.mode === "move-supply") dragState.mode = "none";
          d3.select(this).style("cursor", "grab");
        })
    );

    const demandRotateDrag = d3.drag<SVGCircleElement, unknown>()
      .on("start", (event) => {
        if (dragState.mode !== "none") return;
        dragState.mode = "rotate-demand";
        demandHit.style("pointer-events", "none");
        supplyHit.style("pointer-events", "none");
        demandEdgeGrab.style("pointer-events", "none");
        supplyEdgeGrab.style("pointer-events", "none");
        demandRotatePivotQ = qEq;
        demandRotatePivotP = pEq;
        demandRotateStartElasticity = demandElasticity;
        demandRotateStartY = event.sourceEvent.clientY;
      })
      .on("drag", (event) => {
        if (dragState.mode !== "rotate-demand") return;
        const dy = event.sourceEvent.clientY - demandRotateStartY;
        const elasticityPerPixel = 0.2;
        const nextElasticity = Math.round(Math.max(0, Math.min(100, demandRotateStartElasticity + dy * elasticityPerPixel)) * 10) / 10;
        const quantizedSlope = elasticityToSlope(nextElasticity);
        const nextIntercept = demandRotatePivotP + quantizedSlope * demandRotatePivotQ;
        onValuesChange({
          demandSlope: nextElasticity,
          demandIntercept: Number(nextIntercept.toFixed(2)),
          priceLevel: Number(demandRotatePivotP.toFixed(2))
        });
      })
      .on("end", () => {
        if (dragState.mode === "rotate-demand") dragState.mode = "none";
        demandHit.style("pointer-events", "stroke");
        supplyHit.style("pointer-events", "stroke");
        demandEdgeGrab.style("pointer-events", "all");
        supplyEdgeGrab.style("pointer-events", "all");
      });

    const supplyRotateDrag = d3.drag<SVGCircleElement, unknown>()
      .on("start", (event) => {
        if (dragState.mode !== "none") return;
        dragState.mode = "rotate-supply";
        demandHit.style("pointer-events", "none");
        supplyHit.style("pointer-events", "none");
        demandEdgeGrab.style("pointer-events", "none");
        supplyEdgeGrab.style("pointer-events", "none");
        supplyRotatePivotQ = qEq;
        supplyRotatePivotP = pEq;
        supplyRotateStartElasticity = supplyElasticity;
        supplyRotateStartY = event.sourceEvent.clientY;
      })
      .on("drag", (event) => {
        if (dragState.mode !== "rotate-supply") return;
        const dy = event.sourceEvent.clientY - supplyRotateStartY;
        const elasticityPerPixel = 0.2;
        const nextElasticity = Math.round(Math.max(0, Math.min(100, supplyRotateStartElasticity - dy * elasticityPerPixel)) * 10) / 10;
        const quantizedSlope = elasticityToSlope(nextElasticity);
        const nextIntercept = supplyRotatePivotP - quantizedSlope * supplyRotatePivotQ;
        onValuesChange({
          supplySlope: nextElasticity,
          supplyIntercept: Number(nextIntercept.toFixed(2)),
          priceLevel: Number(supplyRotatePivotP.toFixed(2))
        });
      })
      .on("end", () => {
        if (dragState.mode === "rotate-supply") dragState.mode = "none";
        demandHit.style("pointer-events", "stroke");
        supplyHit.style("pointer-events", "stroke");
        demandEdgeGrab.style("pointer-events", "all");
        supplyEdgeGrab.style("pointer-events", "all");
      });

    demandHandle.call(
      demandRotateDrag
    );
    demandRotHit.call(
      demandRotateDrag
    );

    supplyHandle.call(
      supplyRotateDrag
    );
    supplyRotHit.call(
      supplyRotateDrag
    );
  }
};