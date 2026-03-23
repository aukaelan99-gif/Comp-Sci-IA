import { useMemo, useState } from "react";
import { DiagramPreview } from "./components/DiagramPreview";
import { diagramTemplates } from "./templates/diagramTemplates";
import type { DiagramTemplate, ExportPayload, ParameterDefinition } from "./types";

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

  const selectTemplate = (nextTemplate: DiagramTemplate): void => {
    setSelectedId(nextTemplate.id);
    setValues(buildDefaults(nextTemplate));
    setVisibleControls(nextTemplate.parameters.map((item) => item.name));
    setStatus(`Loaded ${nextTemplate.name}`);
  };

  const updateValue = (parameter: ParameterDefinition, rawValue: string): void => {
    const nextValue = parameter.type === "slider" ? Number(rawValue) : rawValue;
    setValues((current) => ({ ...current, [parameter.name]: nextValue }));
  };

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

        <DiagramPreview template={selectedTemplate} values={values} />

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