import * as d3 from "d3";

type Pt = { q: number; p: number };

type InteractionMode = "none" | "move-demand" | "move-supply" | "rotate-demand" | "rotate-supply";
type DragState = {
  mode: InteractionMode;
  startIntercept: number;
  startCoord: number;
  pivotQ: number;
  pivotP: number;
  startElasticity: number;
  startClientY: number;
};

const dragStateBySvg = new WeakMap<SVGSVGElement, DragState>();
const attachedBySvg = new WeakSet<SVGSVGElement>();

const getDragState = (svgNode: SVGSVGElement): DragState => {
  const existing = dragStateBySvg.get(svgNode);
  if (existing) return existing;
  const initial: DragState = {
    mode: "none",
    startIntercept: 0, startCoord: 0,
    pivotQ: 0, pivotP: 0,
    startElasticity: 50, startClientY: 0,
  };
  dragStateBySvg.set(svgNode, initial);
  return initial;
};

const ELASTICITY_MIN_ANGLE = 0.01;
const ELASTICITY_MAX_ANGLE = Math.PI / 2 - 0.01;
const VERTICAL_THRESHOLD = 99.5;
const HORIZONTAL_THRESHOLD = 0.5;

const elasticityToSlope = (elasticity: number): number => {
  const clamped = Math.max(0, Math.min(100, elasticity));
  if (clamped <= HORIZONTAL_THRESHOLD) return 0;
  const angle = ELASTICITY_MIN_ANGLE + (ELASTICITY_MAX_ANGLE - ELASTICITY_MIN_ANGLE) * (clamped / 100);
  return Math.tan(angle);
};

const isVert = (e: number): boolean => e >= VERTICAL_THRESHOLD;
const isHoriz = (e: number): boolean => e <= HORIZONTAL_THRESHOLD;

/* Read a live value stashed on the SVG node */
const lv = (n: SVGSVGElement, k: string, fallback: number): number =>
  Number((n as unknown as Record<string, unknown>)[`__${k}`] ?? fallback);

export const drawSupplyDemand = (
  svgNode: SVGSVGElement,
  values: Record<string, number | string>,
  onValuesChange?: (next: Record<string, number>) => void
): void => {
  const ds = getDragState(svgNode);
  const width = 700;
  const height = 700;
  const margin = { top: 72, right: 64, bottom: 76, left: 76 };
  const innerSize = Math.min(width - margin.left - margin.right, height - margin.top - margin.bottom);
  const xStart = margin.left;
  const yEnd = margin.top + innerSize;

  const svg = d3.select(svgNode);
  svg.attr("viewBox", `0 0 ${width} ${height}`);

  /* ---- One-time DOM scaffold ---- */
  let chart = svg.select<SVGGElement>(".chart");
  if (chart.empty()) {
    svg.selectAll("*").remove();
    svg.append("defs").append("clipPath").attr("id", "sd-clip")
      .append("rect").attr("x", xStart).attr("y", margin.top)
      .attr("width", innerSize).attr("height", innerSize);
    chart = svg.append<SVGGElement>("g").attr("class", "chart");
    chart.append("g").attr("class", "x-axis").attr("transform", `translate(0,${yEnd})`);
    chart.append("g").attr("class", "y-axis").attr("transform", `translate(${xStart},0)`);
    const cl = chart.append("g").attr("clip-path", "url(#sd-clip)");
    // hit zones (must be below visible lines for pointer-events ordering)
    cl.append("path").attr("class", "demand-hit").attr("fill", "none").attr("stroke", "transparent").attr("stroke-width", 18).style("pointer-events", "stroke").style("cursor", "grab");
    cl.append("path").attr("class", "supply-hit").attr("fill", "none").attr("stroke", "transparent").attr("stroke-width", 18).style("pointer-events", "stroke").style("cursor", "grab");
    cl.append("line").attr("class", "demand-vert-hit").attr("stroke", "transparent").attr("stroke-width", 18).style("pointer-events", "none").style("cursor", "grab");
    cl.append("line").attr("class", "supply-vert-hit").attr("stroke", "transparent").attr("stroke-width", 18).style("pointer-events", "none").style("cursor", "grab");
    // visible lines
    cl.append("path").attr("class", "demand-line").attr("fill", "none").attr("stroke", "#2d6a4f").attr("stroke-width", 3).style("pointer-events", "none");
    cl.append("path").attr("class", "supply-line").attr("fill", "none").attr("stroke", "#355070").attr("stroke-width", 3).style("pointer-events", "none");
    cl.append("line").attr("class", "demand-vert-line").attr("stroke", "#2d6a4f").attr("stroke-width", 3).attr("opacity", 0);
    cl.append("line").attr("class", "supply-vert-line").attr("stroke", "#355070").attr("stroke-width", 3).attr("opacity", 0);
    // guide lines
    cl.append("line").attr("class", "price-h").attr("stroke", "#7a8c92").attr("stroke-width", 1.5).attr("stroke-dasharray", "4 4");
    cl.append("line").attr("class", "qd-v").attr("stroke", "#2d6a4f").attr("stroke-width", 1.5).attr("stroke-dasharray", "4 4");
    cl.append("line").attr("class", "qs-v").attr("stroke", "#355070").attr("stroke-width", 1.5).attr("stroke-dasharray", "4 4");
    cl.append("circle").attr("class", "qd-dot").attr("r", 5).attr("fill", "#2d6a4f");
    cl.append("circle").attr("class", "qs-dot").attr("r", 5).attr("fill", "#355070");
    cl.append("circle").attr("class", "eq-handle").attr("r", 7).attr("fill", "#1d3557").attr("stroke", "#f1faee").attr("stroke-width", 1.5);
    // rotation handles + oversized hit circles
    cl.append("circle").attr("class", "d-rot-handle").attr("r", 8).attr("fill", "#2d6a4f").attr("opacity", 0.95).attr("stroke", "#f1faee").attr("stroke-width", 1.4).style("cursor", "ns-resize");
    cl.append("circle").attr("class", "s-rot-handle").attr("r", 8).attr("fill", "#355070").attr("opacity", 0.95).attr("stroke", "#f1faee").attr("stroke-width", 1.4).style("cursor", "ns-resize");
    cl.append("circle").attr("class", "d-rot-hit").attr("r", 18).attr("fill", "transparent").style("pointer-events", "all").style("cursor", "ns-resize");
    cl.append("circle").attr("class", "s-rot-hit").attr("r", 18).attr("fill", "transparent").style("pointer-events", "all").style("cursor", "ns-resize");
    // labels
    cl.append("text").attr("class", "qd-label").attr("fill", "#2d6a4f").style("font-size", "11px");
    cl.append("text").attr("class", "qs-label").attr("fill", "#355070").style("font-size", "11px");
    cl.append("line").attr("class", "policy-line").attr("stroke-width", 3).attr("stroke-dasharray", "8 5");
    cl.append("line").attr("class", "policy-hit").attr("stroke", "transparent").attr("stroke-width", 18).style("pointer-events", "stroke").style("cursor", "ns-resize");
    cl.append("text").attr("class", "policy-label").style("font-size", "12px");
    chart.append("text").attr("class", "p-label").attr("fill", "#7a8c92").style("font-size", "11px");
    chart.append("text").attr("class", "label-qty").attr("fill", "#24353a").text("Quantity");
    chart.append("text").attr("class", "label-price").attr("x", 12).attr("y", 18).attr("fill", "#24353a").text("Price");
    chart.append("text").attr("class", "legend-d").attr("fill", "#2d6a4f").text("Demand");
    chart.append("text").attr("class", "legend-s").attr("fill", "#355070").text("Supply");
  }

  /* ---- Read values ---- */
  const dInt = Number(values.demandIntercept ?? 100);
  const dEl = Number(values.demandSlope ?? 50);
  const sInt = Number(values.supplyIntercept ?? 0);
  const sEl = Number(values.supplySlope ?? 50);
  const dSlope = elasticityToSlope(dEl);
  const sSlope = elasticityToSlope(sEl);
  const dV = isVert(dEl);
  const sV = isVert(sEl);
  const dH = isHoriz(dEl);
  const sH = isHoriz(sEl);
  const showD = Number(values._showDemand ?? 1) === 1;
  const showS = Number(values._showSupply ?? 1) === 1;
  const pricePolicy = String(values.pricePolicy ?? "none");
  const policyPrice = Number(values.policyPrice ?? 55);
  const qMax = Math.max(20, Number(values.quantityMax ?? 100));
  const pMax = Math.max(20, Number(values.priceMax ?? 100));
  const tick = Math.max(1, Number(values.tickInterval ?? 10));
  const qMin5 = qMax * 0.05;
  const qMax5 = qMax * 0.95;
  const pMin5 = pMax * 0.05;
  const pMax5 = pMax * 0.95;

  const x = d3.scaleLinear().domain([0, qMax]).range([xStart, xStart + innerSize]);
  const y = d3.scaleLinear().domain([0, pMax]).range([yEnd, margin.top]);
  chart.select<SVGGElement>(".x-axis").call(d3.axisBottom(x).tickValues(d3.range(0, qMax + tick, tick)));
  chart.select<SVGGElement>(".y-axis").call(d3.axisLeft(y).tickValues(d3.range(0, pMax + tick, tick)));

  /* ---- Vertical-line Q positions ---- */
  const dVertQ = dV ? Math.max(qMin5, Math.min(qMax5, dInt / 2)) : 0;
  const sVertQ = sV ? Math.max(qMin5, Math.min(qMax5, sInt + 50)) : 0;

  /* ---- Curve data ---- */
  const qs = d3.range(Math.ceil(qMin5), Math.floor(qMax5) + 1);
  const cutP = pMin5 + 0.5;
  const demand: Pt[] = dV ? [] : qs.map((q: number) => ({ q, p: dInt - dSlope * q }));
  const supply: Pt[] = sV ? [] : qs.map((q: number) => ({ q, p: sInt + sSlope * q }));
  const visLine = d3.line<Pt>().defined((d: Pt) => d.p > cutP).x((d: Pt) => x(d.q)).y((d: Pt) => y(d.p));
  const hitLine = d3.line<Pt>().x((d: Pt) => x(d.q)).y((d: Pt) => y(Math.max(pMin5, Math.min(pMax5, d.p))));

  /* ---- Equilibrium ---- */
  let qEq: number, pEq: number;
  if (dV && sV) { qEq = (dVertQ + sVertQ) / 2; pEq = pMax / 2; }
  else if (dV) { qEq = dVertQ; pEq = sInt + sSlope * dVertQ; }
  else if (sV) { qEq = sVertQ; pEq = dInt - dSlope * sVertQ; }
  else if (dSlope + sSlope < 1e-6) { qEq = qMax / 2; pEq = (dInt + sInt) / 2; }
  else { qEq = (dInt - sInt) / (dSlope + sSlope); pEq = dInt - dSlope * qEq; }

  /* ---- Select elements ---- */
  const dLine = svg.select<SVGPathElement>(".demand-line");
  const sLine = svg.select<SVGPathElement>(".supply-line");
  const dHit = svg.select<SVGPathElement>(".demand-hit");
  const sHit = svg.select<SVGPathElement>(".supply-hit");
  const dVLine = svg.select<SVGLineElement>(".demand-vert-line");
  const sVLine = svg.select<SVGLineElement>(".supply-vert-line");
  const dVHit = svg.select<SVGLineElement>(".demand-vert-hit");
  const sVHit = svg.select<SVGLineElement>(".supply-vert-hit");
  const dRot = svg.select<SVGCircleElement>(".d-rot-handle");
  const sRot = svg.select<SVGCircleElement>(".s-rot-handle");
  const dRotH = svg.select<SVGCircleElement>(".d-rot-hit");
  const sRotH = svg.select<SVGCircleElement>(".s-rot-hit");

  /* ---- Draw demand ---- */
  if (dV && showD) {
    dVLine.attr("x1", x(dVertQ)).attr("x2", x(dVertQ)).attr("y1", y(pMax5)).attr("y2", y(pMin5)).attr("opacity", 1);
    dVHit.attr("x1", x(dVertQ)).attr("x2", x(dVertQ)).attr("y1", y(pMax5)).attr("y2", y(pMin5)).style("pointer-events", "stroke");
    dLine.attr("d", null).attr("opacity", 0);
    dHit.attr("d", null).style("pointer-events", "none");
  } else if (!dV && showD) {
    dVLine.attr("opacity", 0); dVHit.style("pointer-events", "none");
    dLine.datum(demand).attr("d", visLine).attr("opacity", 1);
    dHit.datum(demand).attr("d", hitLine).style("pointer-events", "stroke");
  } else {
    dVLine.attr("opacity", 0); dVHit.style("pointer-events", "none");
    dLine.attr("opacity", 0); dHit.style("pointer-events", "none");
  }

  /* ---- Draw supply ---- */
  if (sV && showS) {
    sVLine.attr("x1", x(sVertQ)).attr("x2", x(sVertQ)).attr("y1", y(pMax5)).attr("y2", y(pMin5)).attr("opacity", 1);
    sVHit.attr("x1", x(sVertQ)).attr("x2", x(sVertQ)).attr("y1", y(pMax5)).attr("y2", y(pMin5)).style("pointer-events", "stroke");
    sLine.attr("d", null).attr("opacity", 0);
    sHit.attr("d", null).style("pointer-events", "none");
  } else if (!sV && showS) {
    sVLine.attr("opacity", 0); sVHit.style("pointer-events", "none");
    sLine.datum(supply).attr("d", visLine).attr("opacity", 1);
    sHit.datum(supply).attr("d", hitLine).style("pointer-events", "stroke");
  } else {
    sVLine.attr("opacity", 0); sVHit.style("pointer-events", "none");
    sLine.attr("opacity", 0); sHit.style("pointer-events", "none");
  }

  /* ---- Price level guides ---- */
  const pLvl = Number(values.priceLevel ?? 50);
  const qd = dV ? dVertQ : (dSlope < 1e-6 ? qMax / 2 : Math.max(0, (dInt - pLvl) / dSlope));
  const qsv = sV ? sVertQ : (sSlope < 1e-6 ? qMax / 2 : Math.max(0, (pLvl - sInt) / sSlope));

  svg.select(".price-h").attr("x1", xStart + 12).attr("x2", x(Math.max(qd, qsv))).attr("y1", y(pLvl)).attr("y2", y(pLvl));
  svg.select(".qd-v").attr("x1", x(qd)).attr("x2", x(qd)).attr("y1", yEnd - 12).attr("y2", y(pLvl)).attr("opacity", showD ? 1 : 0);
  svg.select(".qs-v").attr("x1", x(qsv)).attr("x2", x(qsv)).attr("y1", yEnd - 12).attr("y2", y(pLvl)).attr("opacity", showS ? 1 : 0);
  svg.select(".qd-dot").attr("cx", x(qd)).attr("cy", y(pLvl)).attr("opacity", showD ? 1 : 0);
  svg.select(".qs-dot").attr("cx", x(qsv)).attr("cy", y(pLvl)).attr("opacity", showS ? 1 : 0);
  svg.select(".eq-handle").attr("cx", x(qEq)).attr("cy", y(pEq)).attr("opacity", showD && showS ? 1 : 0);

  /* ---- Rotation handle positions ---- */
  let dhx: number, dhy: number, shx: number, shy: number;
  if (dV) { dhx = x(dVertQ); dhy = y(pMax5); }
  else {
    const vd = demand.filter((p) => p.p > cutP && p.p < pMax5);
    const hp = vd.length > 0 ? vd[vd.length - 1] : { q: qMax5, p: Math.max(pMin5, Math.min(pMax5, dInt - dSlope * qMax5)) };
    dhx = x(hp.q); dhy = y(hp.p);
  }
  if (sV) { shx = x(sVertQ); shy = y(pMax5); }
  else {
    const vs = supply.filter((p) => p.p > cutP && p.p < pMax5);
    const hp = vs.length > 0 ? vs[vs.length - 1] : { q: qMax5, p: Math.max(pMin5, Math.min(pMax5, sInt + sSlope * qMax5)) };
    shx = x(hp.q); shy = y(hp.p);
  }
  dRot.attr("cx", dhx).attr("cy", dhy).attr("opacity", showD ? 0.95 : 0);
  sRot.attr("cx", shx).attr("cy", shy).attr("opacity", showS ? 0.95 : 0);
  dRotH.attr("cx", dhx).attr("cy", dhy).style("pointer-events", showD ? "all" : "none");
  sRotH.attr("cx", shx).attr("cy", shy).style("pointer-events", showS ? "all" : "none");

  /* ---- Labels ---- */
  svg.select(".qd-label").attr("x", x(qd) + 8).attr("y", y(pLvl) - 10).text(showD ? `Qd = ${Math.round(qd)}` : "");
  svg.select(".qs-label").attr("x", x(qsv) + 8).attr("y", y(pLvl) + 18).text(showS ? `Qs = ${Math.round(qsv)}` : "");
  chart.select(".p-label").attr("x", 4).attr("y", y(pLvl) + 4).text(`P = ${Math.round(pLvl)}`);
  const showPol = pricePolicy !== "none";
  const polCol = pricePolicy === "ceiling" ? "#bc3908" : "#7f5539";
  svg.select(".policy-line")
    .attr("x1", xStart)
    .attr("x2", xStart + innerSize)
    .attr("y1", y(policyPrice))
    .attr("y2", y(policyPrice))
    .attr("stroke", polCol)
    .attr("opacity", showPol ? 1 : 0);
  svg.select(".policy-hit")
    .attr("x1", xStart)
    .attr("x2", xStart + innerSize)
    .attr("y1", y(policyPrice))
    .attr("y2", y(policyPrice))
    .attr("opacity", showPol ? 1 : 0)
    .style("pointer-events", showPol ? "stroke" : "none");
  svg.select(".policy-label")
    .attr("x", xStart + 6)
    .attr("y", y(policyPrice) - 8)
    .attr("fill", polCol)
    .attr("opacity", showPol ? 1 : 0)
    .text(pricePolicy === "ceiling" ? "Price Ceiling" : pricePolicy === "floor" ? "Price Floor" : "");
    /* ---- Attach drag handler for price policy ---- */
    if (onValuesChange && !svgNode.__policyDragAttached) {
      svgNode.__policyDragAttached = true;
      const n = svgNode;
      svg.select<SVGLineElement>(".policy-hit").call(
        d3.drag<SVGLineElement, unknown>()
          .on("start", function (this: SVGLineElement, event: d3.D3DragEvent<SVGLineElement, unknown, unknown>) {
            if (ds.mode !== "none") return;
            ds.mode = "move-policy";
            ds.startIntercept = lv(n, "policyPrice", 55);
            ds.startCoord = event.y;
            d3.select(this).style("cursor", "grabbing");
          })
          .on("drag", function (this: SVGLineElement, event: d3.D3DragEvent<SVGLineElement, unknown, unknown>) {
            if (ds.mode !== "move-policy") return;
            const pPerPx = lv(n, "pMax", 100) / lv(n, "innerSize", innerSize);
            let newPrice = ds.startIntercept - (event.y - ds.startCoord) * pPerPx;
            const pMin = 0, pMax = lv(n, "pMax", 100);
            newPrice = Math.max(pMin, Math.min(pMax, newPrice));
            onValuesChange({ policyPrice: +newPrice.toFixed(2) });
          })
          .on("end", function (this: SVGLineElement) {
            if (ds.mode === "move-policy") ds.mode = "none";
            d3.select(this).style("cursor", "ns-resize");
          })
      );
    }
  chart.select(".label-qty").attr("x", xStart + innerSize - 16).attr("y", yEnd + 46);
  chart.select(".legend-d").attr("x", width - 154).attr("y", 34).attr("opacity", showD ? 1 : 0.3);
  chart.select(".legend-s").attr("x", width - 154).attr("y", 56).attr("opacity", showS ? 1 : 0.3);

  /* ---- Pointer-events during active drag ---- */
  const rotating = ds.mode.startsWith("rotate");
  const moving = ds.mode.startsWith("move");
  if (rotating) { dHit.style("pointer-events", "none"); sHit.style("pointer-events", "none"); dVHit.style("pointer-events", "none"); sVHit.style("pointer-events", "none"); }
  if (moving) { dRotH.style("pointer-events", "none"); sRotH.style("pointer-events", "none"); }

  /* ---- Attach drag handlers ONCE ---- */
  if (onValuesChange && !attachedBySvg.has(svgNode)) {
    attachedBySvg.add(svgNode);
    const n = svgNode; // shorthand

    /* MOVE DEMAND (path) */
    dHit.call(d3.drag<SVGPathElement, unknown>()
      .on("start", function (this: SVGPathElement, event: d3.D3DragEvent<SVGPathElement, unknown, unknown>) {
        if (ds.mode !== "none") return;
        ds.mode = "move-demand"; ds.startIntercept = lv(n, "dInt", 100); ds.startCoord = event.y;
        d3.select(this).style("cursor", "grabbing");
      })
      .on("drag", function (this: SVGPathElement, event: d3.D3DragEvent<SVGPathElement, unknown, unknown>) {
        if (ds.mode !== "move-demand") return;
        const pPerPx = lv(n, "pMax", 100) / lv(n, "innerSize", innerSize);
        const dP = -(event.y - ds.startCoord) * pPerPx;
        const ni = ds.startIntercept + dP;
        const dS = lv(n, "dSlope", 1); const sS = lv(n, "sSlope", 1); const si = lv(n, "sInt", 0);
        // If either curve is perfectly horizontal or vertical, just move intercept directly
        if (sS < 1e-6 || dS < 1e-6 || sS > 1e6 || dS > 1e6) {
          onValuesChange({ demandIntercept: +ni.toFixed(2) });
        } else {
          const nq = (ni - si) / (dS + sS); const np = ni - dS * nq;
          onValuesChange({ demandIntercept: +ni.toFixed(2), priceLevel: +np.toFixed(2) });
        }
      })
      .on("end", function (this: SVGPathElement) { if (ds.mode === "move-demand") ds.mode = "none"; d3.select(this).style("cursor", "grab"); })
    );

    /* MOVE DEMAND (vertical) */
    dVHit.call(d3.drag<SVGLineElement, unknown>()
      .on("start", function (this: SVGLineElement, event: d3.D3DragEvent<SVGLineElement, unknown, unknown>) {
        if (ds.mode !== "none") return;
        ds.mode = "move-demand"; ds.startIntercept = lv(n, "dInt", 100); ds.startCoord = event.x;
        d3.select(this).style("cursor", "grabbing");
      })
      .on("drag", function (this: SVGLineElement, event: d3.D3DragEvent<SVGLineElement, unknown, unknown>) {
        if (ds.mode !== "move-demand") return;
        const qPerPx = lv(n, "qMax", 100) / lv(n, "innerSize", innerSize);
        const dQ = (event.x - ds.startCoord) * qPerPx;
        const ni = ds.startIntercept + dQ;
        onValuesChange({ demandIntercept: +ni.toFixed(2) });
      })
      .on("end", function (this: SVGLineElement) { if (ds.mode === "move-demand") ds.mode = "none"; d3.select(this).style("cursor", "grab"); })
    );

    /* MOVE SUPPLY (path) */
    sHit.call(d3.drag<SVGPathElement, unknown>()
      .on("start", function (this: SVGPathElement, event: d3.D3DragEvent<SVGPathElement, unknown, unknown>) {
        if (ds.mode !== "none") return;
        ds.mode = "move-supply"; ds.startIntercept = lv(n, "sInt", 0); ds.startCoord = event.y;
        d3.select(this).style("cursor", "grabbing");
      })
      .on("drag", function (this: SVGPathElement, event: d3.D3DragEvent<SVGPathElement, unknown, unknown>) {
        if (ds.mode !== "move-supply") return;
        const pPerPx = lv(n, "pMax", 100) / lv(n, "innerSize", innerSize);
        const dP = -(event.y - ds.startCoord) * pPerPx;
        const ni = ds.startIntercept + dP;
        const dS = lv(n, "dSlope", 1); const sS = lv(n, "sSlope", 1); const di = lv(n, "dInt", 100);
        // If either curve is perfectly horizontal or vertical, just move intercept directly
        if (dS < 1e-6 || sS < 1e-6 || dS > 1e6 || sS > 1e6) {
          onValuesChange({ supplyIntercept: +ni.toFixed(2) });
        } else {
          const nq = (di - ni) / (dS + sS); const np = di - dS * nq;
          onValuesChange({ supplyIntercept: +ni.toFixed(2), priceLevel: +np.toFixed(2) });
        }
      })
      .on("end", function (this: SVGPathElement) { if (ds.mode === "move-supply") ds.mode = "none"; d3.select(this).style("cursor", "grab"); })
    );

    /* MOVE SUPPLY (vertical) */
    sVHit.call(d3.drag<SVGLineElement, unknown>()
      .on("start", function (this: SVGLineElement, event: d3.D3DragEvent<SVGLineElement, unknown, unknown>) {
        if (ds.mode !== "none") return;
        ds.mode = "move-supply"; ds.startIntercept = lv(n, "sInt", 0); ds.startCoord = event.x;
        d3.select(this).style("cursor", "grabbing");
      })
      .on("drag", function (this: SVGLineElement, event: d3.D3DragEvent<SVGLineElement, unknown, unknown>) {
        if (ds.mode !== "move-supply") return;
        const qPerPx = lv(n, "qMax", 100) / lv(n, "innerSize", innerSize);
        const dQ = (event.x - ds.startCoord) * qPerPx;
        const ni = ds.startIntercept + dQ;
        onValuesChange({ supplyIntercept: +ni.toFixed(2) });
      })
      .on("end", function (this: SVGLineElement) { if (ds.mode === "move-supply") ds.mode = "none"; d3.select(this).style("cursor", "grab"); })
    );

    /* ROTATE DEMAND */
    const dRotDrag = d3.drag<SVGCircleElement, unknown>()
      .on("start", function (this: SVGCircleElement, event: d3.D3DragEvent<SVGCircleElement, unknown, unknown>) {
        if (ds.mode !== "none") return;
        ds.mode = "rotate-demand";
        ds.pivotQ = lv(n, "qEq", 50); ds.pivotP = lv(n, "pEq", 50);
        ds.startElasticity = lv(n, "dEl", 50);
        ds.startClientY = (event.sourceEvent as MouseEvent).clientY;
      })
      .on("drag", function (this: SVGCircleElement, event: d3.D3DragEvent<SVGCircleElement, unknown, unknown>) {
        if (ds.mode !== "rotate-demand") return;
        const dy = (event.sourceEvent as MouseEvent).clientY - ds.startClientY;
        const ne = Math.round(Math.max(0, Math.min(100, ds.startElasticity + dy * 0.2)) * 10) / 10;
        if (isVert(ne)) {
          onValuesChange({ demandSlope: ne, demandIntercept: +(ds.pivotQ * 2).toFixed(2), priceLevel: +ds.pivotP.toFixed(2) });
        } else {
          const sl = elasticityToSlope(ne);
          onValuesChange({ demandSlope: ne, demandIntercept: +(ds.pivotP + sl * ds.pivotQ).toFixed(2), priceLevel: +ds.pivotP.toFixed(2) });
        }
      })
      .on("end", function () { if (ds.mode === "rotate-demand") ds.mode = "none"; });
    dRot.call(dRotDrag);
    dRotH.call(dRotDrag);

    /* ROTATE SUPPLY */
    const sRotDrag = d3.drag<SVGCircleElement, unknown>()
      .on("start", function (this: SVGCircleElement, event: d3.D3DragEvent<SVGCircleElement, unknown, unknown>) {
        if (ds.mode !== "none") return;
        ds.mode = "rotate-supply";
        ds.pivotQ = lv(n, "qEq", 50); ds.pivotP = lv(n, "pEq", 50);
        ds.startElasticity = lv(n, "sEl", 50);
        ds.startClientY = (event.sourceEvent as MouseEvent).clientY;
      })
      .on("drag", function (this: SVGCircleElement, event: d3.D3DragEvent<SVGCircleElement, unknown, unknown>) {
        if (ds.mode !== "rotate-supply") return;
        const dy = (event.sourceEvent as MouseEvent).clientY - ds.startClientY;
        const ne = Math.round(Math.max(0, Math.min(100, ds.startElasticity - dy * 0.2)) * 10) / 10;
        if (isVert(ne)) {
          onValuesChange({ supplySlope: ne, supplyIntercept: +(ds.pivotQ - 50).toFixed(2), priceLevel: +ds.pivotP.toFixed(2) });
        } else {
          const sl = elasticityToSlope(ne);
          onValuesChange({ supplySlope: ne, supplyIntercept: +(ds.pivotP - sl * ds.pivotQ).toFixed(2), priceLevel: +ds.pivotP.toFixed(2) });
        }
      })
      .on("end", function () { if (ds.mode === "rotate-supply") ds.mode = "none"; });
    sRot.call(sRotDrag);
    sRotH.call(sRotDrag);
  }

  /* ---- Stash live values for drag handlers ---- */
  const stash = svgNode as unknown as Record<string, unknown>;
  stash.__dInt = dInt; stash.__sInt = sInt;
  stash.__dSlope = dSlope; stash.__sSlope = sSlope;
  stash.__dEl = dEl; stash.__sEl = sEl;
  stash.__pMax = pMax; stash.__qMax = qMax;
  stash.__innerSize = innerSize;
  stash.__qEq = qEq; stash.__pEq = pEq;
};
