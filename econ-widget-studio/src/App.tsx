import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { DiagramPreview } from "./components/DiagramPreview";
import { diagramTemplates } from "./templates/diagramTemplates";
import type { DiagramTemplate, ExportPayload, ParameterDefinition } from "./types";

const ELASTICITY_MIN_ANGLE = 0.01;
const ELASTICITY_MAX_ANGLE = Math.PI / 2 - 0.01;
const HORIZONTAL_THRESHOLD = 0.5;

const elasticityToSlope = (elasticity: number): number => {
  const clamped = Math.max(0, Math.min(100, elasticity));
  if (clamped <= HORIZONTAL_THRESHOLD) return 0;
  const angle = ELASTICITY_MIN_ANGLE + (ELASTICITY_MAX_ANGLE - ELASTICITY_MIN_ANGLE) * (clamped / 100);
  return Math.tan(angle);
};

const buildDefaults = (template: DiagramTemplate): Record<string, number | string> => {
  return template.parameters.reduce<Record<string, number | string>>((result, parameter) => {
    result[parameter.name] = parameter.default;
    return result;
  }, {});
};

export const App = (): JSX.Element => {
  const selectedTemplate = useMemo(
    () => diagramTemplates.find((t) => t.baseType === "supply_demand") ?? diagramTemplates[0],
    []
  );

  const defaultValues = useMemo(() => buildDefaults(selectedTemplate), [selectedTemplate]);
  const [values, setValues] = useState<Record<string, number | string>>(() => buildDefaults(selectedTemplate));
  const [visibleControls, setVisibleControls] = useState<string[]>(() => selectedTemplate.parameters.map((item) => item.name));
  const [status, setStatus] = useState<string>("Ready to export widget.");
  const [showDemand, setShowDemand] = useState(true);
  const [showSupply, setShowSupply] = useState(true);
  const pendingValuesRef = useRef<Record<string, number> | null>(null);
  const rafRef = useRef<number | null>(null);

  const updateValue = (parameter: ParameterDefinition, rawValue: string): void => {
    const nextValue = parameter.type === "slider" || parameter.type === "number" ? Number(rawValue) : rawValue;

    if (
      selectedTemplate.baseType === "supply_demand" &&
      (parameter.name === "demandSlope" || parameter.name === "supplySlope" || parameter.name === "demandIntercept" || parameter.name === "supplyIntercept")
    ) {
      setValues((current) => {
        const currentDemandElasticity = Number(current.demandSlope ?? 50);
        const currentSupplyElasticity = Number(current.supplySlope ?? 50);
        const currentDemandSlope = elasticityToSlope(currentDemandElasticity);
        const currentSupplySlope = elasticityToSlope(currentSupplyElasticity);

        const currentDemandIntercept = Number(current.demandIntercept ?? 100);
        const currentSupplyIntercept = Number(current.supplyIntercept ?? 0);
        const slopeSum = currentDemandSlope + currentSupplySlope;
        const currentQEq = slopeSum < 1e-6 ? 50 : (currentDemandIntercept - currentSupplyIntercept) / slopeSum;
        const currentPEq = slopeSum < 1e-6 ? (currentDemandIntercept + currentSupplyIntercept) / 2 : currentDemandIntercept - currentDemandSlope * currentQEq;

        if (parameter.name === "demandSlope") {
          const nextDemandElasticity = Number(nextValue);
          const nextDemandSlope = elasticityToSlope(nextDemandElasticity);
          const nextDemandIntercept = currentPEq + nextDemandSlope * currentQEq;
          return {
            ...current,
            demandSlope: nextDemandElasticity,
            demandIntercept: Number(nextDemandIntercept.toFixed(2)),
            priceLevel: Number(currentPEq.toFixed(2))
          };
        }

        if (parameter.name === "supplySlope") {
          const nextSupplyElasticity = Number(nextValue);
          const nextSupplySlope = elasticityToSlope(nextSupplyElasticity);
          const nextSupplyIntercept = currentPEq - nextSupplySlope * currentQEq;
          return {
            ...current,
            supplySlope: nextSupplyElasticity,
            supplyIntercept: Number(nextSupplyIntercept.toFixed(2)),
            priceLevel: Number(currentPEq.toFixed(2))
          };
        }

        if (parameter.name === "demandIntercept") {
          return { ...current, demandIntercept: Number(Number(nextValue).toFixed(2)) };
        }

        return { ...current, supplyIntercept: Number(Number(nextValue).toFixed(2)) };
      });
      return;
    }

    setValues((current) => ({ ...current, [parameter.name]: nextValue }));
  };

  const updateValues = (next: Record<string, number>): void => {
    pendingValuesRef.current = { ...(pendingValuesRef.current ?? {}), ...next };

    if (rafRef.current !== null) return;

    rafRef.current = window.requestAnimationFrame(() => {
      const pending = pendingValuesRef.current;
      pendingValuesRef.current = null;
      rafRef.current = null;
      if (!pending) return;

      setValues((current) => {
        const merged: Record<string, number | string> = { ...current, ...pending };
        return merged;
      });
    });
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const toggleControlVisibility = (name: string): void => {
    setVisibleControls((current) => {
      if (current.includes(name)) {
        return current.filter((item) => item !== name);
      }
      return [...current, name];
    });
  };

  const handleExport = async (): Promise<void> => {
    if (!window.econStudio) {
      setStatus("Electron bridge not available. Run from desktop app shell.");
      return;
    }

    const payload: ExportPayload = {
      template: selectedTemplate,
      values,
      visibleControls
    };

    const result = await window.econStudio.exportWidget(payload);
    if (result.ok) {
      setStatus(`Exported to ${result.folder}`);
      return;
    }
    setStatus(result.message);
  };

  const handleReset = useCallback((): void => {
    setValues({ ...defaultValues });
    setShowDemand(true);
    setShowSupply(true);
  }, [defaultValues]);

  const valuesWithVisibility = useMemo(() => ({
    ...values,
    _showDemand: showDemand ? 1 : 0,
    _showSupply: showSupply ? 1 : 0,
  }), [values, showDemand, showSupply]);

  return (
    <main className="page">
      <section className="workspace graph-focused">
        <DiagramPreview template={selectedTemplate} values={valuesWithVisibility} onValuesChange={updateValues} />

        <section className="control-panel">
          <div className="graph-buttons">
            <button
              className={`curve-toggle${showDemand ? " active demand" : ""}`}
              type="button"
              onClick={() => setShowDemand((v) => !v)}
            >
              {showDemand ? "Hide" : "Show"} Demand
            </button>
            <button
              className={`curve-toggle${showSupply ? " active supply" : ""}`}
              type="button"
              onClick={() => setShowSupply((v) => !v)}
            >
              {showSupply ? "Hide" : "Show"} Supply
            </button>
            <button className="reset-button" type="button" onClick={handleReset}>
              Reset Graph
            </button>
          </div>

          <h2>Parameters</h2>
          {selectedTemplate.parameters.map((parameter) => (
            <div key={parameter.name} className="control-row">
              <label>{parameter.label}</label>
              {parameter.type === "slider" ? (
                <>
                  <input
                    type="range"
                    min={parameter.min}
                    max={parameter.max}
                    step={parameter.step ?? 1}
                    value={Number(values[parameter.name])}
                    onChange={(event) => updateValue(parameter, event.target.value)}
                  />
                  <strong>{values[parameter.name]}</strong>
                </>
              ) : parameter.type === "number" ? (
                <input
                  type="number"
                  min={parameter.min}
                  max={parameter.max}
                  step={parameter.step ?? 1}
                  value={Number(values[parameter.name])}
                  onChange={(event) => updateValue(parameter, event.target.value)}
                />
              ) : (
                <select
                  value={String(values[parameter.name])}
                  onChange={(event) => updateValue(parameter, event.target.value)}
                >
                  {parameter.options?.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}

          <section className="export-panel">
            <h2>Widget Controls in Export</h2>
            {selectedTemplate.parameters.map((parameter) => (
              <label key={parameter.name} className="checkbox-row">
                <input
                  type="checkbox"
                  checked={visibleControls.includes(parameter.name)}
                  onChange={() => toggleControlVisibility(parameter.name)}
                />
                {parameter.label}
              </label>
            ))}
            <button className="export-button" type="button" onClick={() => void handleExport()}>
              Export Embed Widget
            </button>
            <p className="status-text">{status}</p>
          </section>
        </section>
      </section>
    </main>
  );
};