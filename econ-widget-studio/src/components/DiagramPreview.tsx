import { useEffect, useRef } from "react";
import type { DiagramTemplate } from "../types";
import { drawSupplyDemand } from "../renderers/supplyDemandRenderer";

type Props = {
  template: DiagramTemplate;
  values: Record<string, number | string>;
};

export const DiagramPreview = ({ template, values }: Props): JSX.Element => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!svgRef.current) {
      return;
    }

    if (template.baseType === "supply_demand") {
      drawSupplyDemand(svgRef.current, values);
      return;
    }

    drawSupplyDemand(svgRef.current, values);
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