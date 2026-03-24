import { useEffect, useRef } from "react";
import * as d3 from "d3";
import type { DiagramTemplate } from "../types";
import { drawSupplyDemand } from "../renderers/supplyDemandRenderer";
import { drawAdAs } from "../renderers/adAsRenderer";
import { drawMarketStructure } from "../renderers/marketStructureRenderer";

type Props = {
  template: DiagramTemplate;
  values: Record<string, number | string>;
  onValuesChange?: (next: Record<string, number>) => void;
};

export const DiagramPreview = ({ template, values, onValuesChange }: Props): JSX.Element => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const lastBaseType = useRef<string>("");

  useEffect(() => {
    if (!svgRef.current) return;

    // Clear persistent elements when switching between diagram types
    if (lastBaseType.current !== template.baseType) {
      d3.select(svgRef.current).selectAll("*").remove();
      lastBaseType.current = template.baseType;
    }

    switch (template.baseType) {
      case "supply_demand":
        drawSupplyDemand(svgRef.current, values, onValuesChange);
        return;
      case "ad_as":
        drawAdAs(svgRef.current, values);
        return;
      case "market_structure":
        drawMarketStructure(svgRef.current, values);
        return;
    }
  }, [template, values]);

  return (
    <section className="preview-panel">
      <header className="preview-header">
        <h2>{template.name}</h2>
        <p>{template.category}</p>
      </header>
      <svg ref={svgRef} className="preview-canvas" />
    </section>
  );
};