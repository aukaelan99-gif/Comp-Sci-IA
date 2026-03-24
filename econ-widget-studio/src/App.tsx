import { useEffect, useMemo, useRef, useState } from "react";
import { DiagramPreview } from "./components/DiagramPreview";
import { diagramTemplates } from "./templates/diagramTemplates";
import type { DiagramTemplate, ExportPayload, ParameterDefinition } from "./types";

const ELASTICITY_MIN_ANGLE = 0.01;
const ELASTICITY_MAX_ANGLE = Math.PI / 2 - 0.01;

const elasticityToSlope = (elasticity: number): number => {
  const clamped = Math.max(0, Math.min(100, elasticity));
  const angle = ELASTICITY_MIN_ANGLE + (ELASTICITY_MAX_ANGLE - ELASTICITY_MIN_ANGLE) * (clamped / 100);
  return Math.tan(angle);
};

const buildDefaults = (template: DiagramTemplate): Record<string, number | string> => {
  return template.parameters.reduce<Record<string, number | string>>((result, parameter) => {
    result[parameter.name] = parameter.default;
    return result;
  }, {});
};

const groupedByCategory = diagramTemplates.reduce<Record<string, DiagramTemplate[]>>((result, template) => {
  if (!result[template.category]) {
    result[template.category] = [];
  }
  result[template.category].push(template);
  return result;
}, {});

export const App = (): JSX.Element => {
  const [selectedId, setSelectedId] = useState<string>(diagramTemplates[0].id);

  const selectedTemplate = useMemo(
    () => diagramTemplates.find((template) => template.id === selectedId) ?? diagramTemplates[0],
    [selectedId]
  );

  const [values, setValues] = useState<Record<string, number | string>>(() => buildDefaults(diagramTemplates[0]));
  const [visibleControls, setVisibleControls] = useState<string[]>(() => diagramTemplates[0].parameters.map((item) => item.name));
  const [status, setStatus] = useState<string>("Ready to export widget.");
  const pendingValuesRef = useRef<Record<string, number> | null>(null);
  const rafRef = useRef<number | null>(null);

  const selectTemplate = (nextTemplate: DiagramTemplate): void => {
    setSelectedId(nextTemplate.id);
    setValues(buildDefaults(nextTemplate));
    setVisibleControls(nextTemplate.parameters.map((item) => item.name));
    setStatus(`Loaded ${nextTemplate.name}`);
  };

  const updateValue = (parameter: ParameterDefinition, rawValue: string): void => {
    const nextValue = parameter.type === "slider" || parameter.type === "number" ? Number(rawValue) : rawValue;

    if (
      selectedTemplate.baseType === "supply_demand" &&
      (parameter.name === "demandSlope" || parameter.name === "supplySlope" || parameter.name === "demandIntercept" || parameter.name === "supplyIntercept")
    ) {
      setValues((current) => {
        const demandParam = selectedTemplate.parameters.find((item) => item.name === "demandIntercept");
        const supplyParam = selectedTemplate.parameters.find((item) => item.name === "supplyIntercept");

        const clampDemandIntercept = (intercept: number): number => {
          const sliderMin = demandParam?.min ?? Number.NEGATIVE_INFINITY;
          const sliderMax = demandParam?.max ?? Number.POSITIVE_INFINITY;
          return Math.max(sliderMin, Math.min(sliderMax, intercept));
        };

        const clampSupplyIntercept = (intercept: number): number => {
          const sliderMin = supplyParam?.min ?? Number.NEGATIVE_INFINITY;
          const sliderMax = supplyParam?.max ?? Number.POSITIVE_INFINITY;
          return Math.max(sliderMin, Math.min(sliderMax, intercept));
        };

        const currentDemandElasticity = Number(current.demandSlope ?? 50);
        const currentSupplyElasticity = Number(current.supplySlope ?? 50);
        const currentDemandSlope = elasticityToSlope(currentDemandElasticity);
        const currentSupplySlope = elasticityToSlope(currentSupplyElasticity);

        const currentDemandIntercept = clampDemandIntercept(Number(current.demandIntercept ?? 100));
        const currentSupplyIntercept = clampSupplyIntercept(Number(current.supplyIntercept ?? 0));
        const currentQEq = (currentDemandIntercept - currentSupplyIntercept) / (currentDemandSlope + currentSupplySlope);
        const currentPEq = currentDemandIntercept - currentDemandSlope * currentQEq;

        if (parameter.name === "demandSlope") {
          const nextDemandElasticity = Number(nextValue);
          const nextDemandSlope = elasticityToSlope(nextDemandElasticity);
          const nextDemandIntercept = clampDemandIntercept(currentPEq + nextDemandSlope * currentQEq);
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
          const nextSupplyIntercept = clampSupplyIntercept(currentPEq - nextSupplySlope * currentQEq);
          return {
            ...current,
            supplySlope: nextSupplyElasticity,
            supplyIntercept: Number(nextSupplyIntercept.toFixed(2)),
            priceLevel: Number(currentPEq.toFixed(2))
          };
        }

        if (parameter.name === "demandIntercept") {
          const nextDemandIntercept = clampDemandIntercept(Number(nextValue));
          return { ...current, demandIntercept: Number(nextDemandIntercept.toFixed(2)) };
        }

        const nextSupplyIntercept = clampSupplyIntercept(Number(nextValue));
        return { ...current, supplyIntercept: Number(nextSupplyIntercept.toFixed(2)) };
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

  return (
    <main className="page">
      <aside className="template-browser">
        <h1>Econ Widget Studio</h1>
        <p>Create and export interactive IB Economics diagrams.</p>
        {Object.entries(groupedByCategory).map(([category, templates]) => (
          <section key={category} className="category-block">
            <h2>{category}</h2>
            {templates.map((template) => (
              <button
                key={template.id}
                className={`template-button${selectedTemplate.id === template.id ? " selected" : ""}`}
                onClick={() => selectTemplate(template)}
                type="button"
              >
                {template.name}
              </button>
            ))}
          </section>
        ))}
      </aside>

      <section className="workspace">
        <section className="control-panel">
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
        </section>

        <DiagramPreview template={selectedTemplate} values={values} onValuesChange={updateValues} />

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
    </main>
  );
};