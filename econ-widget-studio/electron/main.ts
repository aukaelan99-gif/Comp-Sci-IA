import { app, BrowserWindow, dialog, ipcMain } from "electron";
import path from "node:path";
import fs from "node:fs/promises";

type ControlType = "slider" | "select" | "number";

type ParameterDefinition = {
  name: string;
  label: string;
  type: ControlType;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  default: number | string;
};

type DiagramTemplate = {
  id: string;
  name: string;
  category: string;
  baseType: string;
  parameters: ParameterDefinition[];
};

type ExportPayload = {
  template: DiagramTemplate;
  values: Record<string, number | string>;
  visibleControls: string[];
};

const createWindow = async (): Promise<void> => {
  const mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: "#f4f0e9",
    webPreferences: {
      preload: path.join(__dirname, "preload.js")
    }
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;

  if (devServerUrl) {
    await mainWindow.loadURL(devServerUrl);
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    await mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }
};

const buildWidgetHtml = (): string => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Econ Widget</title>
    <style>
      body { margin: 0; font-family: "Segoe UI", Tahoma, sans-serif; background: #fffaf2; }
      #economics-widget { width: 100%; min-height: 520px; }
    </style>
    <script src="d3.min.js"></script>
    <script src="widget.js"></script>
  </head>
  <body>
    <div id="economics-widget"></div>
    <script>
      fetch("config.json")
        .then((res) => res.json())
        .then((config) => {
          window.EconomicsWidget.mount("#economics-widget", config);
        });
    </script>
  </body>
</html>`;

const buildWidgetJs = (): string => `
(function () {
  function createControl(control, value, onChange) {
    var wrapper = document.createElement("label");
    wrapper.style.display = "grid";
    wrapper.style.gap = "6px";
    wrapper.style.fontSize = "13px";
    wrapper.style.color = "#314146";

    var caption = document.createElement("span");
    caption.textContent = control.label;
    wrapper.appendChild(caption);

    if (control.type === "slider") {
      var input = document.createElement("input");
      input.type = "range";
      input.min = String(control.min || 0);
      input.max = String(control.max || 100);
      input.step = String(control.step || 1);
      input.value = String(value);
      var currentValue = document.createElement("span");
      currentValue.textContent = String(value);
      input.addEventListener("input", function (event) {
        var nextValue = Number(event.target.value);
        currentValue.textContent = String(nextValue);
        onChange(nextValue);
      });
      wrapper.appendChild(input);
      wrapper.appendChild(currentValue);
      return wrapper;
    }

    if (control.type === "number") {
      var numeric = document.createElement("input");
      numeric.type = "number";
      if (control.min !== undefined) numeric.min = String(control.min);
      if (control.max !== undefined) numeric.max = String(control.max);
      if (control.step !== undefined) numeric.step = String(control.step);
      numeric.value = String(value);
      numeric.addEventListener("input", function (event) {
        onChange(Number(event.target.value));
      });
      wrapper.appendChild(numeric);
      return wrapper;
    }

    var select = document.createElement("select");
    (control.options || []).forEach(function (option) {
      var optionNode = document.createElement("option");
      optionNode.value = option;
      optionNode.textContent = option;
      if (option === value) optionNode.selected = true;
      select.appendChild(optionNode);
    });
    select.addEventListener("change", function (event) {
      onChange(event.target.value);
    });
    wrapper.appendChild(select);
    return wrapper;
  }

  function drawAxes(svg, x, y, xTicks, yTicks, yEnd, xStart) {
    svg.append("g")
      .attr("transform", "translate(0," + yEnd + ")")
      .call(d3.axisBottom(x).tickValues(xTicks));

    svg.append("g")
      .attr("transform", "translate(" + xStart + ",0)")
      .call(d3.axisLeft(y).tickValues(yTicks));
  }

  function drawSupplyDemand(svg, params) {
    var width = 700;
    var height = 700;
    var margin = { top: 52, right: 64, bottom: 76, left: 76 };
    var innerSize = Math.min(width - margin.left - margin.right, height - margin.top - margin.bottom);
    var xStart = margin.left;
    var yEnd = margin.top + innerSize;

    var quantityMax = Math.max(20, Number(params.quantityMax || 100));
    var priceMax = Math.max(20, Number(params.priceMax || 100));
    var tickInterval = Math.max(1, Number(params.tickInterval || 10));

    var x = d3.scaleLinear().domain([0, quantityMax]).range([xStart, xStart + innerSize]);
    var y = d3.scaleLinear().domain([0, priceMax]).range([yEnd, margin.top]);

    var demandIntercept = Number(params.demandIntercept || 90);
    var demandSlope = Math.max(0.2, Number(params.demandSlope || 0.8));
    var supplyIntercept = Number(params.supplyIntercept || 12);
    var supplySlope = Math.max(0.2, Number(params.supplySlope || 0.5));
    var pricePolicy = String(params.pricePolicy || "none");
    var policyPrice = Number(params.policyPrice || 55);

    var demand = d3.range(0, quantityMax + 1).map(function (q) { return { q: q, p: demandIntercept - demandSlope * q }; });
    var supply = d3.range(0, quantityMax + 1).map(function (q) { return { q: q, p: supplyIntercept + supplySlope * q }; });

    var line = d3.line()
      .x(function (d) { return x(d.q); })
      .y(function (d) { return y(d.p); });

    var xTicks = d3.range(0, quantityMax + tickInterval, tickInterval);
    var yTicks = d3.range(0, priceMax + tickInterval, tickInterval);

    svg.selectAll("*").remove();
    svg.attr("viewBox", "0 0 " + width + " " + height);
    drawAxes(svg, x, y, xTicks, yTicks, yEnd, xStart);

    svg.append("path").datum(demand).attr("fill", "none").attr("stroke", "#2d6a4f").attr("stroke-width", 3).attr("d", line);
    svg.append("path").datum(supply).attr("fill", "none").attr("stroke", "#355070").attr("stroke-width", 3).attr("d", line);

    var eqQuantity = (demandIntercept - supplyIntercept) / (demandSlope + supplySlope);
    var eqPrice = demandIntercept - demandSlope * eqQuantity;

    if (eqQuantity >= 0 && eqQuantity <= quantityMax && eqPrice >= 0 && eqPrice <= priceMax) {
      svg.append("line")
        .attr("x1", x(eqQuantity))
        .attr("x2", x(eqQuantity))
        .attr("y1", yEnd)
        .attr("y2", y(eqPrice))
        .attr("stroke", "#7a8c92")
        .attr("stroke-width", 1.5)
        .attr("stroke-dasharray", "4 4");
      svg.append("line")
        .attr("x1", xStart)
        .attr("x2", x(eqQuantity))
        .attr("y1", y(eqPrice))
        .attr("y2", y(eqPrice))
        .attr("stroke", "#7a8c92")
        .attr("stroke-width", 1.5)
        .attr("stroke-dasharray", "4 4");
      svg.append("circle").attr("cx", x(eqQuantity)).attr("cy", y(eqPrice)).attr("r", 5).attr("fill", "#1f2f34");
    }

    if (pricePolicy !== "none") {
      var policyColor = pricePolicy === "ceiling" ? "#bc3908" : "#7f5539";
      svg.append("line")
        .attr("x1", xStart)
        .attr("x2", xStart + innerSize)
        .attr("y1", y(policyPrice))
        .attr("y2", y(policyPrice))
        .attr("stroke", policyColor)
        .attr("stroke-width", 3)
        .attr("stroke-dasharray", "8 5");
    }

    svg.append("text").attr("x", xStart + innerSize - 16).attr("y", yEnd + 46).attr("fill", "#314146").text("Quantity");
    svg.append("text").attr("x", 8).attr("y", 16).attr("fill", "#314146").text("Price");
  }

  function drawAdAs(svg, params) {
    var width = 700;
    var height = 420;
    var margin = { top: 24, right: 24, bottom: 42, left: 48 };

    var x = d3.scaleLinear().domain([0, 100]).range([margin.left, width - margin.right]);
    var y = d3.scaleLinear().domain([0, 100]).range([height - margin.bottom, margin.top]);

    var adShift = Number(params.adShift || 0);
    var srasShift = Number(params.srasShift || 0);

    var ad = d3.range(0, 101).map(function (q) { return { q: q, p: 90 - 0.6 * q + adShift }; });
    var sras = d3.range(0, 101).map(function (q) { return { q: q, p: 18 + 0.52 * q + srasShift }; });
    var line = d3.line().x(function (d) { return x(d.q); }).y(function (d) { return y(d.p); });

    svg.selectAll("*").remove();
    svg.attr("viewBox", "0 0 " + width + " " + height);
    drawAxes(svg, x, y, d3.range(0, 101, 10), d3.range(0, 101, 10), height - margin.bottom, margin.left);

    svg.append("path").datum(ad).attr("fill", "none").attr("stroke", "#2d6a4f").attr("stroke-width", 3).attr("d", line);
    svg.append("path").datum(sras).attr("fill", "none").attr("stroke", "#355070").attr("stroke-width", 3).attr("d", line);
  }

  function drawMarketStructure(svg, params) {
    var width = 700;
    var height = 420;
    var margin = { top: 24, right: 24, bottom: 42, left: 48 };

    var x = d3.scaleLinear().domain([0, 100]).range([margin.left, width - margin.right]);
    var y = d3.scaleLinear().domain([0, 100]).range([height - margin.bottom, margin.top]);

    var markup = Number(params.markup || 15);
    var ar = d3.range(0, 101).map(function (q) { return { q: q, p: 88 - 0.55 * q }; });
    var mr = d3.range(0, 101).map(function (q) { return { q: q, p: 88 - 1.05 * q }; });
    var mc = d3.range(0, 101).map(function (q) { return { q: q, p: 16 + 0.62 * q }; });
    var price = 52 + markup * 0.5;
    var line = d3.line().x(function (d) { return x(d.q); }).y(function (d) { return y(d.p); });

    svg.selectAll("*").remove();
    svg.attr("viewBox", "0 0 " + width + " " + height);
    drawAxes(svg, x, y, d3.range(0, 101, 10), d3.range(0, 101, 10), height - margin.bottom, margin.left);

    svg.append("path").datum(ar).attr("fill", "none").attr("stroke", "#2d6a4f").attr("stroke-width", 3).attr("d", line);
    svg.append("path").datum(mr).attr("fill", "none").attr("stroke", "#355070").attr("stroke-width", 3).attr("d", line);
    svg.append("path").datum(mc).attr("fill", "none").attr("stroke", "#8a5a44").attr("stroke-width", 3).attr("d", line);
    svg.append("line")
      .attr("x1", x(20))
      .attr("x2", x(86))
      .attr("y1", y(price))
      .attr("y2", y(price))
      .attr("stroke", "#bc3908")
      .attr("stroke-width", 3)
      .attr("stroke-dasharray", "7 5");
  }

  function renderByBaseType(svgSelection, template, values) {
    if (template.baseType === "ad_as") {
      drawAdAs(svgSelection, values);
      return;
    }
    if (template.baseType === "market_structure") {
      drawMarketStructure(svgSelection, values);
      return;
    }
    drawSupplyDemand(svgSelection, values);
  }

  function mount(targetSelector, config) {
    var root = document.querySelector(targetSelector);
    root.innerHTML = "";
    root.style.padding = "14px";

    var wrapper = document.createElement("div");
    wrapper.style.display = "grid";
    wrapper.style.gridTemplateColumns = "280px 1fr";
    wrapper.style.gap = "16px";

    var controls = document.createElement("div");
    controls.style.background = "#f8f1e4";
    controls.style.borderRadius = "14px";
    controls.style.padding = "12px";
    controls.style.display = "grid";
    controls.style.gap = "12px";

    var chartPanel = document.createElement("div");
    chartPanel.style.background = "white";
    chartPanel.style.borderRadius = "14px";
    chartPanel.style.padding = "12px";

    var heading = document.createElement("h3");
    heading.textContent = config.template.name;
    heading.style.margin = "0 0 8px";
    chartPanel.appendChild(heading);

    var svg = d3.select(chartPanel).append("svg").node();
    var values = Object.assign({}, config.values);
    var visible = new Set(config.visibleControls || []);

    (config.template.parameters || []).forEach(function (control) {
      if (!visible.has(control.name)) return;
      var node = createControl(control, values[control.name], function (next) {
        values[control.name] = next;
        renderByBaseType(d3.select(svg), config.template, values);
      });
      controls.appendChild(node);
    });

    renderByBaseType(d3.select(svg), config.template, values);
    wrapper.appendChild(controls);
    wrapper.appendChild(chartPanel);
    root.appendChild(wrapper);
  }

  window.EconomicsWidget = { mount: mount };
})();`;

ipcMain.handle("export-widget", async (_event, payload: ExportPayload) => {
  const saveLocation = await dialog.showOpenDialog({
    title: "Select export folder",
    properties: ["openDirectory", "createDirectory"]
  });

  if (saveLocation.canceled || saveLocation.filePaths.length === 0) {
    return { ok: false, message: "Export canceled." };
  }

  const rootFolder = saveLocation.filePaths[0];
  const exportFolder = path.join(rootFolder, `${payload.template.id}-widget`);

  await fs.mkdir(exportFolder, { recursive: true });

  const d3Source = path.join(app.getAppPath(), "node_modules", "d3", "dist", "d3.min.js");
  const d3Target = path.join(exportFolder, "d3.min.js");

  await Promise.all([
    fs.writeFile(path.join(exportFolder, "index.html"), buildWidgetHtml(), "utf8"),
    fs.writeFile(path.join(exportFolder, "widget.js"), buildWidgetJs(), "utf8"),
    fs.writeFile(path.join(exportFolder, "config.json"), JSON.stringify(payload, null, 2), "utf8"),
    fs.copyFile(d3Source, d3Target)
  ]);

  return {
    ok: true,
    message: "Widget export complete.",
    folder: exportFolder
  };
});

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    void createWindow();
  }
});