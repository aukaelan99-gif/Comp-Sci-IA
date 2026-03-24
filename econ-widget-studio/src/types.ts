export type ControlType = "slider" | "select" | "number";

export type ParameterDefinition = {
  name: string;
  label: string;
  type: ControlType;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  default: number | string;
};

export type DiagramTemplate = {
  id: string;
  name: string;
  category: string;
  baseType: "supply_demand" | "ad_as" | "market_structure";
  parameters: ParameterDefinition[];
};

export type ExportPayload = {
  template: DiagramTemplate;
  values: Record<string, number | string>;
  visibleControls: string[];
};