import type { DiagramTemplate } from "../types";

export const diagramTemplates: DiagramTemplate[] = [
  {
    id: "tax_specific",
    name: "Demand and Supply",
    category: "Micro - Government Intervention",
    baseType: "supply_demand",
    parameters: [
      {
        name: "taxRate",
        label: "Tax per unit",
        type: "slider",
        min: 0,
        max: 40,
        step: 1,
        default: 10
      },
      {
        name: "demandShift",
        label: "Demand shift",
        type: "slider",
        min: -20,
        max: 20,
        step: 1,
        default: 0
      },
      {
        name: "demandElasticity",
        label: "Demand elasticity",
        type: "select",
        options: ["elastic", "inelastic"],
        default: "elastic"
      }
    ],
    fixedData: {
      demandIntercept: 90,
      supplyIntercept: 14
    },
    initialView: {
      showTaxRevenue: true,
      showDWL: true
    },
    extras: {
      showTaxRevenue: true,
      showDWL: true
    }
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