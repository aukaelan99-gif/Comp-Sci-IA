import type { DiagramTemplate } from "../types";

export const diagramTemplates: DiagramTemplate[] = [
  {
    id: "tax_specific",
    name: "Demand and Supply",
    category: "Micro - Government Intervention",
    baseType: "supply_demand",
    parameters: [
      {
        name: "demandIntercept",
        label: "Demand intercept",
        type: "slider",
        min: -100,
        max: 200,
        step: 1,
        default: 100
      },
      {
        name: "demandSlope",
        label: "Demand elasticity (0=perfect elastic, 100=perfect inelastic)",
        type: "slider",
        min: 0,
        max: 100,
        step: 1,
        default: 50
      },
      {
        name: "supplyIntercept",
        label: "Supply intercept",
        type: "slider",
        min: -100,
        max: 200,
        step: 1,
        default: 0
      },
      {
        name: "supplySlope",
        label: "Supply elasticity (0=perfect elastic, 100=perfect inelastic)",
        type: "slider",
        min: 0,
        max: 100,
        step: 1,
        default: 50
      },
      {
        name: "priceLevel",
        label: "Price level",
        type: "slider",
        min: 0,
        max: 100,
        step: 1,
        default: 50
      },
      {
        name: "pricePolicy",
        label: "Price policy",
        type: "select",
        options: ["none", "ceiling", "floor"],
        default: "none"
      },
      {
        name: "policyPrice",
        label: "Policy price",
        type: "slider",
        min: 0,
        max: 100,
        step: 1,
        default: 55
      },
      {
        name: "quantityMax",
        label: "Quantity axis max",
        type: "slider",
        min: 20,
        max: 400,
        step: 10,
        default: 100
      },
      {
        name: "priceMax",
        label: "Price axis max",
        type: "slider",
        min: 20,
        max: 400,
        step: 10,
        default: 100
      },
      {
        name: "tickInterval",
        label: "Axis interval",
        type: "number",
        min: 1,
        max: 100,
        step: 1,
        default: 10
      }
    ]
  },
  {
    id: "ad_as_shift",
    name: "AD/AS Shift",
    category: "Macro - AD/AS",
    baseType: "ad_as",
    parameters: [
      {
        name: "adShift",
        label: "AD shift",
        type: "slider",
        min: -25,
        max: 25,
        step: 1,
        default: 0
      },
      {
        name: "srasShift",
        label: "SRAS shift",
        type: "slider",
        min: -25,
        max: 25,
        step: 1,
        default: 0
      }
    ]
  },
  {
    id: "monopoly_markup",
    name: "Monopoly Markup",
    category: "Micro - Market Structures",
    baseType: "market_structure",
    parameters: [
      {
        name: "markup",
        label: "Markup amount",
        type: "slider",
        min: 0,
        max: 35,
        step: 1,
        default: 15
      }
    ]
  }
];