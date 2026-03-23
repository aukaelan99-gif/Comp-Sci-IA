export type ControlType = "slider" | "select";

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
  fixedData?: Record<string, number | string | boolean>;
  initialView?: Record<string, boolean>;
  extras?: Record<string, unknown>;
};

export type ExportPayload = {
  template: DiagramTemplate;
  values: Record<string, number | string>;
  visibleControls: string[];
};