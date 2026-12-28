// Component [Properties] + Measure — unified DesignDoc-inspired Figma plugin
figma.showUI(__html__, { width: 430, height: 760, themeColors: true });

// componente [Properties] — Figma Plugin runtime
// Extracts real component definitions and instance values. Descriptions marked
// "suggested" are heuristic UI copy, never written back to the Figma document.



function cleanPropertyName(raw) {
  return String(raw || "").replace(/#\d+:\d+$/, "");
}
function inferDescription(name, type) {
  const n = cleanPropertyName(name).toLowerCase();
  const known = {
    state: "Defines the component's interaction or feedback state.",
    size: "Controls the component's size scale.",
    variant: "Selects a visual or behavioral variant.",
    color: "Controls the component's color treatment.",
    appearance: "Defines the visual appearance of the component.",
    disabled: "Enables or disables interaction with the component.",
    loading: "Displays the component's loading state.",
    icon: "Controls the icon displayed by the component.",
    showicon: "Shows or hides the associated icon.",
    showmedia: "Shows or hides the media element.",
    label: "Defines the text label displayed by the component.",
    title: "Defines the component's title text.",
    description: "Defines the supporting description text.",
    caption: "Defines the supporting caption text."
  };
  if (known[n]) return { text: known[n], source: "suggested" };
  const byType = {
    BOOLEAN: "Controls whether the associated layer or feature is visible.",
    TEXT: "Defines editable text content displayed by the component.",
    INSTANCE_SWAP: "Allows the nested instance to be replaced with an approved component.",
    VARIANT: "Defines one of the available component configurations.",
    SLOT: "Defines a flexible content area within the component."
  };
  return { text: byType[type] || "No description is available in Figma.", source: "suggested" };
}
function getDefinitions(node) {
  try { return node.componentPropertyDefinitions || {}; } catch (_) { return {}; }
}
function getVariantChildren(setNode) {
  return (setNode.children || []).filter(n => n.type === "COMPONENT");
}
function variantValuesFromChildren(setNode, propertyName) {
  const clean = cleanPropertyName(propertyName);
  const values = [];
  for (const child of getVariantChildren(setNode)) {
    let value;
    try {
      const vp = child.variantProperties || {};
      value = vp[clean];
    } catch (_) {}
    if (value === undefined) {
      const props = child.componentProperties || {};
      for (const [key, prop] of Object.entries(props)) {
        if (cleanPropertyName(key) === clean && prop && prop.type === "VARIANT") value = prop.value;
      }
    }
    if (value !== undefined && !values.includes(String(value))) values.push(String(value));
  }
  return values;
}
function serializePreferredValues(def) {
  return (def.preferredValues || []).map(v => ({
    type: v.type || "COMPONENT",
    key: v.key || null,
    name: v.name || null
  }));
}
async function resolveTarget(node) {
  if (!node) return null;
  if (node.type === "INSTANCE") {
    let main = null;
    try { main = await node.getMainComponentAsync(); } catch (_) {}
    if (!main) return { node, source: null, set: null, instance: node };
    let set = null;
    if (main.parent && main.parent.type === "COMPONENT_SET") set = main.parent;
    return { node, source: set || main, set, instance: node, main };
  }
  if (node.type === "COMPONENT") {
    const set = node.parent && node.parent.type === "COMPONENT_SET" ? node.parent : null;
    return { node, source: set || node, set, instance: null, main: node };
  }
  if (node.type === "COMPONENT_SET") return { node, source: node, set: node, instance: null, main: null };
  return null;
}
function serializeNodeInfo(node) {
  return {
    id: node.id,
    name: node.name,
    type: node.type,
    description: node.description || "",
    descriptionMarkdown: node.descriptionMarkdown || "",
    remote: !!node.remote,
    width: Math.round(node.width || 0),
    height: Math.round(node.height || 0)
  };
}
// Collect only nested instances explicitly exposed by the selected parent.
// Figma exposes this relationship through InstanceNode.isExposedInstance and,
// for a selected parent instance, InstanceNode.exposedInstances. Do not infer
// exposure from layer names or slash-separated property IDs.
async function collectNestedInstanceGroups(roots) {
  const groups = [];
  const seen = new Set();

  function isVisibleWithinRoot(instance, root) {
    let current = instance;
    while (current) {
      if (current.visible === false) return false;
      if (current.id === root.id) return true;
      current = current.parent;
    }
    return false;
  }

  async function readInstanceProperties(instance) {
    let main = null;
    try { main = await instance.getMainComponentAsync(); } catch (_) {}
    if (!main) return { main: null, properties: [] };

    let definitions = {};
    let currentProperties = {};
    try { definitions = main.componentPropertyDefinitions || {}; } catch (_) {}
    try { currentProperties = instance.componentProperties || {}; } catch (_) {}

    // Variant definitions live on the ComponentSet, while the selected
    // variant instance carries the live values. Include those definitions
    // as a fallback without replacing the component's own definitions.
    let parentSet = null;
    try {
      if (main.parent && main.parent.type === "COMPONENT_SET") parentSet = main.parent;
    } catch (_) {}
    if (parentSet) {
      try {
        const setDefinitions = parentSet.componentPropertyDefinitions || {};
        definitions = { ...setDefinitions, ...definitions };
      } catch (_) {}
    }

    // Do not require a 1:1 key match between definitions and live values.
    // Figma can expose a property in one map while the other map is partial
    // (for example with remote/library instances or variant collisions).
    // Preserve the native definition order first, then append any live-only
    // entries in the order returned by componentProperties.
    const orderedIds = [];
    const seenIds = new Set();
    for (const id of Object.keys(definitions)) {
      if (!seenIds.has(id)) { seenIds.add(id); orderedIds.push(id); }
    }
    for (const id of Object.keys(currentProperties)) {
      if (!seenIds.has(id)) { seenIds.add(id); orderedIds.push(id); }
    }

    const properties = [];
    for (const propertyId of orderedIds) {
      const definition = definitions[propertyId] || null;
      const current = currentProperties[propertyId] || null;
      if (!definition && !current) continue;

      const type = (definition && definition.type) || (current && current.type) || "UNKNOWN";
      // Definitions establish which controls are available; current values
      // establish what the selected instance currently displays. If Figma
      // omits a live entry, show the real default instead of dropping it.
      const value = current && Object.prototype.hasOwnProperty.call(current, "value")
        ? current.value
        : (definition && definition.defaultValue !== undefined ? definition.defaultValue : null);

      properties.push({
        id: propertyId,
        rawName: propertyId,
        name: cleanPropertyName(propertyId),
        type,
        value,
        hasCurrentValue: !!current,
        defaultValue: definition && definition.defaultValue !== undefined ? definition.defaultValue : null,
        values: definition && Array.isArray(definition.variantOptions) ? definition.variantOptions.slice() : [],
        preferredValues: definition ? serializePreferredValues(definition) : []
      });
    }
    return { main, properties };
  }
  // Figma's exposedInstances is the authoritative list of nested instances
  // whose controls appear in the selected parent's Properties panel.
  // Traverse that API recursively so exposed controls inside an exposed
  // nested instance (for example Tag -> _base tag) are also documented.
  async function collectFromParentInstance(parentInstance, rootBoundary, variantName, parentPath, depth) {
    if (!parentInstance || depth > 8) return;
    let exposed = [];
    try {
      exposed = Array.isArray(parentInstance.exposedInstances) ? parentInstance.exposedInstances : [];
    } catch (_) {}

    // Keep the sequence returned by Figma's exposedInstances API. It
    // follows the parent's exposed-instance hierarchy; never alphabetize
    // these groups, because that would diverge from the native Properties UI.
    for (const instance of exposed) {
      if (!instance || instance.type !== "INSTANCE") continue;
      if (!isVisibleWithinRoot(instance, rootBoundary)) continue;

      const identity = `${variantName || ""}|${instance.id}`;
      if (seen.has(identity)) continue;
      seen.add(identity);

      const { main, properties } = await readInstanceProperties(instance);
      const instanceName = instance.name || (main && main.name) || "Nested instance";
      const path = [parentPath, instanceName].filter(Boolean).join(" / ");

      // Keep a group even if it has no direct controls but contains another
      // explicitly exposed nested instance. It mirrors the hierarchy in
      // Figma's Properties panel without inventing properties.
      let childExposed = [];
      try {
        childExposed = Array.isArray(instance.exposedInstances) ? instance.exposedInstances : [];
      } catch (_) {}

      if (properties.length || childExposed.length) {
        groups.push({
          id: instance.id,
          name: instanceName,
          path: [variantName, path].filter(Boolean).join(" / "),
          componentName: main ? main.name : "",
          properties
        });
      }

      await collectFromParentInstance(instance, rootBoundary, variantName, path, depth + 1);
    }
  }

  for (const entry of roots || []) {
    const componentRoot = entry.node;
    if (!componentRoot) continue;

    let parentInstance = null;
    let temporary = false;

    if (componentRoot.type === "INSTANCE") {
      parentInstance = componentRoot;
    } else if (componentRoot.type === "COMPONENT") {
      try {
        parentInstance = componentRoot.createInstance();
        temporary = true;
      } catch (_) {}
    }

    if (!parentInstance) continue;

    try {
      await collectFromParentInstance(
        parentInstance,
        parentInstance,
        entry.variantName || "",
        "",
        0
      );
    } finally {
      // The temporary instance is used only to ask Figma for the exact
      // exposedInstances list and live default values; never leave it behind.
      if (temporary && parentInstance && !parentInstance.removed) {
        try { parentInstance.remove(); } catch (_) {}
      }
    }
  }

  return groups;
}
async function inspectSelection() {
  try {
  const selected = figma.currentPage.selection;
  if (!selected.length) {
    figma.ui.postMessage({ type: "inspection", payload: { empty: true } });
    return;
  }
  // Prefer a directly selected supported node. If multiple nodes are selected,
  // inspect the first supported component-like node instead of failing on a frame.
  let selectedNode = selected[0];
  if (!["COMPONENT", "COMPONENT_SET", "INSTANCE"].includes(selectedNode.type)) {
    selectedNode = selected.find(n => ["COMPONENT", "COMPONENT_SET", "INSTANCE"].includes(n.type)) || selectedNode;
  }
  const target = await resolveTarget(selectedNode);
  if (!target) {
    figma.ui.postMessage({
      type: "unsupported",
      message: "Selecciona un componente, un Component Set o una instancia."
    });
    return;
  }
  const { source, set, instance, main } = target;
  if (!source) {
    figma.ui.postMessage({
      type: "unsupported",
      message: "No se pudo resolver el componente principal de esta instancia."
    });
    return;
  }

  const defs = getDefinitions(source);
  const instanceProps = instance ? (instance.componentProperties || {}) : {};
  const properties = Object.entries(defs).map(([key, def]) => {
    const type = def.type || "UNKNOWN";
    const current = instanceProps[key];
    const description = def.description
      ? { text: def.description, source: "figma" }
      : inferDescription(key, type);
    let values = Array.isArray(def.variantOptions) ? def.variantOptions.slice() : [];
    if (type === "VARIANT" && !values.length && set) values = variantValuesFromChildren(set, key);
    return {
      id: key,
      name: cleanPropertyName(key),
      rawName: key,
      type,
      defaultValue: def.defaultValue === undefined ? null : def.defaultValue,
      currentValue: current ? current.value : null,
      hasCurrentValue: !!current,
      values,
      preferredValues: serializePreferredValues(def),
      description: description.text,
      descriptionSource: description.source
    };
  });

  const variants = set ? getVariantChildren(set).map(child => ({
    id: child.id,
    name: child.name,
    properties: (() => {
      try { return child.variantProperties || {}; } catch (_) { return {}; }
    })()
  })) : [];

  // Resolve the exact nested instances exposed in Figma's native Properties panel.
  let nestedRoots = [];
  if (instance) {
    nestedRoots = [{ node: instance, variantName: "" }];
  } else if (set && !main) {
    nestedRoots = getVariantChildren(set).map(variant => ({ node: variant, variantName: variant.name || "" }));
  } else if (main) {
    nestedRoots = [{ node: main, variantName: "" }];
  } else if (source) {
    nestedRoots = [{ node: source, variantName: "" }];
  }
  const nestedInstanceGroups = await collectNestedInstanceGroups(nestedRoots);

  const payload = {
    empty: false,
    selectionCount: selected.length,
    selectionName: selected[0].name,
    selectedType: selected[0].type,
    component: serializeNodeInfo(source),
    mainComponent: main ? serializeNodeInfo(main) : null,
    componentSet: set ? serializeNodeInfo(set) : null,
    instance: instance ? {
      id: instance.id,
      name: instance.name,
      properties: instanceProps
    } : null,
    properties,
    nestedInstanceGroups,
    variants,
    inspectedAt: new Date().toISOString()
  };
  figma.ui.postMessage({ type: "inspection", payload });
  } catch (error) {
    figma.ui.postMessage({
      type: "runtime-error",
      message: error && error.message ? error.message : String(error)
    });
    console.error("componente [Properties]:", error);
  }
}


async function createText(parent, text, x, y, size, color, weight) {
  const node = figma.createText();
  node.fontName = { family: "Lexend", style: weight || "Regular" };
  node.fontSize = size || 12;
  node.fills = [{ type: "SOLID", color: color || { r: 0.16, g: 0.16, b: 0.16 } }];
  node.characters = String(text == null ? "" : text);
  node.x = x; node.y = y;
  parent.appendChild(node);
  return node;
}
function makeFrame(parent, name, x, y, width, height, fill, radius) {
  const f = figma.createFrame();
  f.name = name; f.x = x; f.y = y; f.resize(width, height);
  f.fills = [{ type: "SOLID", color: fill || { r: 1, g: 1, b: 1 } }];
  f.strokes = [{ type: "SOLID", color: { r: 0.86, g: 0.86, b: 0.86 } }];
  f.strokeWeight = 1; f.cornerRadius = radius || 12;
  f.clipsContent = false;
  parent.appendChild(f);
  return f;
}
function addTag(parent, label, x, y, fill, color) {
  const f = makeFrame(parent, label, x, y, Math.max(54, label.length * 6.5 + 16), 22, fill || {r:.91,g:.96,b:.96}, 11);
  f.strokes = [];
  createText(f, label, 8, 4, 10, color || {r:.02,g:.43,b:.48}, "Medium");
  return f;
}
async function createDocumentationFrame(payload) {
  try {
    await figma.loadFontAsync({family:"Lexend",style:"Regular"});
    await figma.loadFontAsync({family:"Lexend",style:"Medium"});
    await figma.loadFontAsync({family:"Lexend",style:"Bold"});
  } catch (fontError) {
    figma.notify("No se pudo cargar Lexend. Verifica que la fuente esté disponible en Figma.", {error:true});
    throw fontError;
  }

  const props = payload.properties || [];
  const nestedInstanceGroups = payload.nestedInstanceGroups || [];
  const variants = payload.variants || [];
  const frameWidth = 1510;
  const previewW = 720, panelW = 350, gap = 16, pad = 24;
  const rowH = 43, groupH = 25, panelTop = 50;

  // Estimate each panel independently so long instance-property lists never
  // overflow the frame. Variant children are not rendered as instance rows.
  const componentPanelHeight = Math.max(280, 86 + Math.max(props.length, 1) * rowH);
  const nestedPropertyCount = nestedInstanceGroups.reduce((sum, group) => sum + (group.properties || []).length, 0);
  const nestedGroupPathRows = nestedInstanceGroups.reduce((sum, group) =>
    sum + (group.path && group.path.split(" / ").length > 1 ? 1 : 0), 0);
  const instancePanelHeight = Math.max(
    280,
    panelTop + nestedInstanceGroups.length * (groupH + 17) +
      nestedGroupPathRows * 12 + nestedPropertyCount * rowH + 24
  );
  const panelHeight = Math.max(componentPanelHeight, instancePanelHeight);
  const frameHeight = Math.max(570, panelHeight + 48);

  const C = {
    canvas:{r:.955,g:.955,b:.955}, white:{r:1,g:1,b:1},
    border:{r:.86,g:.86,b:.86}, text:{r:.13,g:.13,b:.13},
    secondary:{r:.48,g:.48,b:.48}, tertiary:{r:.62,g:.62,b:.62},
    blue:{r:.04,g:.57,b:.91}, subtle:{r:.965,g:.965,b:.965}
  };

  const doc = figma.createFrame();
  doc.name = `${payload.component.name} — Documentación de propiedades`;
  doc.resize(frameWidth, frameHeight);
  doc.fills = [{type:"SOLID",color:C.canvas}];
  doc.cornerRadius = 14;
  doc.clipsContent = false;
  figma.currentPage.appendChild(doc);
  doc.x = Math.round(figma.viewport.center.x - frameWidth/2);
  doc.y = Math.round(figma.viewport.center.y - frameHeight/2);

  const preview = makeFrame(doc, "Vista previa", pad, pad, previewW, frameHeight-48, C.white, 12);
  preview.strokes = [{type:"SOLID",color:C.border}];
  await createText(preview, "COMPONENTE", 18, 16, 10, C.secondary, "Bold");

  const previewNodeId = payload.instance ? payload.instance.id :
    (payload.mainComponent ? payload.mainComponent.id : payload.component.id);
  const previewSource = previewNodeId ? await figma.getNodeByIdAsync(previewNodeId) : null;
  if (previewSource && "clone" in previewSource) {
    try {
      const clone = previewSource.clone();
      preview.appendChild(clone);
      const maxW = previewW - 72, maxH = frameHeight - 170;
      const scale = Math.min(1, maxW / Math.max(clone.width,1), maxH / Math.max(clone.height,1));
      clone.rescale(scale);
      clone.x = Math.max(24, (previewW-clone.width)/2);
      clone.y = Math.max(66, (frameHeight-48-clone.height)/2 - 8);
    } catch(e) {
      await createText(preview, "No se pudo mostrar la vista previa.", 24, 70, 12, C.secondary);
    }
  } else {
    await createText(preview, payload.component.name, 24, 70, 20, C.text, "Bold");
  }

  async function drawControl(panel, item, x, y, width, mode) {
    const type = String(item.type || "UNKNOWN").toUpperCase();
    const value = mode === "instance"
      ? item.value
      : (item.hasCurrentValue ? item.currentValue : item.defaultValue);

    if (type === "BOOLEAN") {
      const on = Boolean(value);
      const toggle = makeFrame(panel, `${item.name} toggle`, x, y+3, 36, 20,
        on ? C.blue : {r:.94,g:.94,b:.94}, 10);
      toggle.strokes = on ? [] : [{type:"SOLID",color:{r:.78,g:.78,b:.78}}];
      const knob = figma.createEllipse();
      knob.resize(14,14); knob.x = on ? 19 : 3; knob.y = 3;
      knob.fills = [{type:"SOLID",color:C.white}]; knob.strokes = [];
      toggle.appendChild(knob);
      return;
    }

    let label = "—";
    if (type === "VARIANT") {
      const selected = value == null ? (item.values && item.values[0]) : value;
      label = selected == null ? "Sin valor" : String(selected);
    } else if (type === "INSTANCE_SWAP") {
      label = value == null ? "Sin instancia" : String(value);
    } else if (value !== null && value !== undefined) {
      label = String(value);
    }

    const control = makeFrame(panel, `${item.name} value`, x, y, width, 28, C.white, 6);
    control.strokes = [{type:"SOLID",color:{r:.84,g:.84,b:.84}}];
    await createText(control, label.length > 30 ? label.slice(0,27)+"…" : label, 9, 7, 11, C.text);
    if (type === "VARIANT" || type === "INSTANCE_SWAP") {
      const chevron = figma.createText();
      chevron.fontName = {family:"Lexend",style:"Regular"};
      chevron.fontSize = 11;
      chevron.fills = [{type:"SOLID",color:C.secondary}];
      chevron.characters = "⌄";
      chevron.x = width-19; chevron.y = 5;
      control.appendChild(chevron);
    }
  }

  const compX = pad + previewW + gap;
  const compPanel = makeFrame(doc, "Propiedades expuestas", compX, pad, panelW, panelHeight, C.white, 12);
  compPanel.strokes = [{type:"SOLID",color:{r:.91,g:.91,b:.91}}];
  await createText(compPanel, "Componente", 18, 17, 15, C.text, "Bold");
  await createText(compPanel, "Archivo actual", 22, 48, 11, C.secondary);

  let y = 82;
  for (const item of props) {
    await createText(compPanel, item.name, 20, y+7, 11, C.secondary);
    await drawControl(compPanel, item, 150, y, 178, "component");
    y += rowH;
  }
  if (!props.length) {
    await createText(compPanel, "Este componente no tiene propiedades configurables.", 20, y+5, 10, C.secondary);
  }

  const instX = compX + panelW + gap;
  const instPanel = makeFrame(doc, "Instancias anidadas", instX, pad, panelW, panelHeight, C.white, 12);
  instPanel.strokes = [{type:"SOLID",color:{r:.91,g:.91,b:.91}}];
  await createText(instPanel, "Propiedades expuestas", 18, 17, 15, C.text, "Bold");

  if (!nestedInstanceGroups.length) {
    const emptyState = await createText(instPanel, "No hay propiedades expuestas en instancias anidadas.", 20, 58, 10, C.secondary);
    emptyState.textAutoResize = "HEIGHT";
    emptyState.resize(Math.max(80, panelW - 40), 32);
    emptyState.textAlignHorizontal = "LEFT";
    emptyState.textAlignVertical = "TOP";
  } else {
    let iy = panelTop;
    for (const group of nestedInstanceGroups) {
      const chevron = figma.createText();
      chevron.fontName = {family:"Lexend",style:"Regular"};
      chevron.fontSize = 12;
      chevron.fills = [{type:"SOLID",color:C.tertiary}];
      chevron.characters = "⌄";
      chevron.x = 18; chevron.y = iy;
      instPanel.appendChild(chevron);
      await createText(instPanel, group.name, 35, iy+1, 11, C.secondary, "Medium");
      iy += groupH;

      const pathParts = group.path ? group.path.split(" / ") : [];
      if (pathParts.length > 1) {
        await createText(instPanel, pathParts.slice(0, -1).join(" / "), 35, iy, 8, C.tertiary);
        iy += 12;
      }
      if (!(group.properties || []).length) {
        await createText(instPanel, "Sin propiedades configurables", 35, iy+5, 9, C.tertiary);
        iy += rowH;
      } else {
        for (const item of group.properties) {
          await createText(instPanel, item.name, 35, iy+7, 10, C.secondary);
          await drawControl(instPanel, item, 150, iy, 178, "instance");
          iy += rowH;
        }
      }
    }
  }

  figma.currentPage.selection = [doc];
  figma.viewport.scrollAndZoomIntoView([doc]);
  figma.notify("Ficha de propiedades creada en el lienzo.");
  figma.ui.postMessage({ type: "documentation-status", message: "Ficha creada en el lienzo.", error: false });
}


const SPACING_COLORS = {
  gap: { r: 214/255, g: 32/255, b: 167/255 },       // #D620A7
  padding: { r: 26/255, g: 119/255, b: 208/255 }, // #1A77D0 · Component padding
  inner: { r: 139/255, g: 88/255, b: 230/255 },     // #8B58E6
  dimension: { r: 0.94, g: 0.25, b: 0.20 },       // Dimensiones: rojo/naranja
  innerPadding: { r: 25/255, g: 136/255, b: 14/255 }, // #19880E · Nested container padding
  white: { r: 1, g: 1, b: 1 },
  spacingText: { r: 0.30, g: 0.31, b: 0.34 }
};
const SPACING_MEASURE_PREFIX = "Medición — ";
const SPACING_AUTO_PREFIX = "Medición automática — ";
let spacingAutoOptions = {
  dimensions: false,
  outerPadding: false,
  innerPadding: false,
  childrenSpacing: false,
  innerGaps: false
};
let spacingAutoSequence = 0;
let spacingOptionsRefreshSequence = 0;
const spacingRound = n => Math.round((Number(n) || 0) * 100) / 100;
const spacingChildrenOf = n => n && "children" in n ? [...n.children] : [];
function spacingVisibleChildren(n) {
  return spacingChildrenOf(n).filter(c => c.visible !== false && c.opacity !== 0 && c.layoutPositioning !== "ABSOLUTE");
}
const spacingIsFrameLike = n => n && ["FRAME","COMPONENT","COMPONENT_SET","INSTANCE","SECTION","GROUP"].includes(n.type);
const spacingIsSupportedSelection = n => n && ["FRAME","COMPONENT","COMPONENT_SET","INSTANCE"].includes(n.type);
const spacingIsAuto = n => n && (n.layoutMode === "HORIZONTAL" || n.layoutMode === "VERTICAL");
function spacingBounds(n) {
  const b = n.absoluteBoundingBox;
  if (b) return {x:b.x,y:b.y,w:b.width,h:b.height,right:b.x+b.width,bottom:b.y+b.height};
  const t=n.absoluteTransform;
  return {x:t[0][2],y:t[1][2],w:n.width,h:n.height,right:t[0][2]+n.width,bottom:t[1][2]+n.height};
}
function spacingBox(n, root) {
  const a=spacingBounds(n), b=spacingBounds(root);
  return {x:a.x-b.x,y:a.y-b.y,w:a.w,h:a.h,right:a.right-b.x,bottom:a.bottom-b.y};
}
function spacingBoundToken(node, property) {
  try {
    const alias = node && node.boundVariables && node.boundVariables[property];
    if (!alias || alias.type !== "VARIABLE_ALIAS" || !alias.id) return null;
    const variable = figma.variables.getVariableById(alias.id);
    return variable && variable.name ? variable.name : null;
  } catch (_) { return null; }
}
function spacingValueLabel(value) {
  // Measurement labels stay concise and predictable: show the numeric px value only.
  // Token bindings remain available in the extracted metadata, but are not rendered on-canvas.
  return `${spacingRound(value)} px`;
}
function spacingLayoutInfo(n) {
  const auto=spacingIsAuto(n);
  return {
    layoutMode:n.layoutMode||"NONE", autoLayout:auto,
    axis:n.layoutMode==="HORIZONTAL"?"row":n.layoutMode==="VERTICAL"?"column":"free",
    paddingTop:n.paddingTop??0,paddingRight:n.paddingRight??0,
    paddingBottom:n.paddingBottom??0,paddingLeft:n.paddingLeft??0,
    paddingTokens:{
      top:spacingBoundToken(n,"paddingTop"),right:spacingBoundToken(n,"paddingRight"),
      bottom:spacingBoundToken(n,"paddingBottom"),left:spacingBoundToken(n,"paddingLeft")
    },
    itemSpacing:auto?(n.itemSpacing??0):null,
    itemSpacingToken:auto?spacingBoundToken(n,"itemSpacing"):null,
    counterAxisSpacing:n.counterAxisSpacing??null,
    counterAxisSpacingToken:auto?spacingBoundToken(n,"counterAxisSpacing"):null,
    widthToken:spacingBoundToken(n,"width"),heightToken:spacingBoundToken(n,"height")
  };
}
function spacingCalculateGaps(parent, root) {
  const info=spacingLayoutInfo(parent);
  const kids=spacingVisibleChildren(parent).filter(c=>typeof c.width==="number"&&typeof c.height==="number");
  if(kids.length<2) return [];
  const boxes=kids.map(n=>({n,b:spacingBox(n,root)}));
  const result=[];
  const addGap=(a,b,axis)=>{
    const start=axis==="column"?a.b.bottom:a.b.right;
    const end=axis==="column"?b.b.y:b.b.x;
    const value=spacingRound(end-start);
    if(value<=0) return;
    const crossStart=axis==="column"?Math.max(a.b.x,b.b.x):Math.max(a.b.y,b.b.y);
    const crossEnd=axis==="column"?Math.min(a.b.right,b.b.right):Math.min(a.b.bottom,b.b.bottom);
    if(crossEnd<=crossStart) return;
    result.push({value,axis,from:a.n.name,to:b.n.name,start,end,crossStart,crossEnd,
      tokenName:info.autoLayout?(axis==="column"?info.itemSpacingToken:info.itemSpacingToken):null,
      x:axis==="column"?(crossStart+crossEnd)/2:(start+end)/2,
      y:axis==="column"?(start+end)/2:(crossStart+crossEnd)/2});
  };
  if(info.autoLayout) {
    const axis=info.axis;
    // Match only siblings on the same visual row/column. This also supports wrapped layouts.
    const ordered=boxes.slice().sort((a,b)=>axis==="column"?(a.b.y-b.b.y):(a.b.x-b.b.x));
    for(let i=0;i<ordered.length;i++) {
      const a=ordered[i];
      let nearest=null, nearestGap=Infinity;
      for(let j=0;j<ordered.length;j++) {
        if(i===j) continue;
        const b=ordered[j];
        const crossOverlap=axis==="column"
          ? Math.min(a.b.right,b.b.right)-Math.max(a.b.x,b.b.x)
          : Math.min(a.b.bottom,b.b.bottom)-Math.max(a.b.y,b.b.y);
        if(crossOverlap<=0) continue;
        const gap=axis==="column"?b.b.y-a.b.bottom:b.b.x-a.b.right;
        if(gap>=0 && gap<nearestGap) { nearest=b; nearestGap=gap; }
      }
      if(nearest && nearestGap>0) addGap(a,nearest,axis);
    }
  } else {
    // For freeform frames, report nearest visible geometric neighbours on both axes.
    for(const a of boxes) {
      for(const axis of ["row","column"]) {
        let nearest=null, nearestGap=Infinity;
        for(const b of boxes) {
          if(a===b) continue;
          const overlap=axis==="column"
            ? Math.min(a.b.right,b.b.right)-Math.max(a.b.x,b.b.x)
            : Math.min(a.b.bottom,b.b.bottom)-Math.max(a.b.y,b.b.y);
          if(overlap<=0) continue;
          const gap=axis==="column"?b.b.y-a.b.bottom:b.b.x-a.b.right;
          if(gap>=0 && gap<nearestGap) {nearest=b;nearestGap=gap;}
        }
        if(nearest && nearestGap>0) addGap(a,nearest,axis);
      }
    }
  }
  // De-duplicate pair/axis combinations while preserving canvas reading order.
  const seen=new Set();
  return result.filter(g=>{const k=`${g.axis}|${g.from}|${g.to}|${g.value}`;if(seen.has(k))return false;seen.add(k);return true;});
}
function spacingCollectNestedGaps(root) {
  const out=[];
  function walk(parent, depth) {
    if(depth>8) return;
    for(const child of spacingVisibleChildren(parent)) {
      if(spacingIsFrameLike(child) && spacingVisibleChildren(child).length>1) spacingCalculateGaps(child,root).forEach(g=>out.push({...g,container:child.name,depth:depth+1}));
      if(child && "children" in child) walk(child,depth+1);
    }
  }
  walk(root,0);
  return out;
}
// Nested container padding belongs to Auto Layout containers inside the selected component.
// The selected component's own Auto Layout padding is measured separately as Component padding.
function spacingCollectNestedPaddings(root) {
  const out=[];
  function walk(parent, depth) {
    if(depth>12) return;
    for(const child of spacingVisibleChildren(parent)) {
      if(spacingIsFrameLike(child) && spacingIsAuto(child)) {
        const layout=spacingLayoutInfo(child);
        const hasPadding=layout.paddingTop>0 || layout.paddingRight>0 || layout.paddingBottom>0 || layout.paddingLeft>0;
        if(hasPadding) out.push({node:child,layout,box:spacingBox(child,root),depth:depth+1});
      }
      if(child && "children" in child) walk(child,depth+1);
    }
  }
  walk(root,0);
  return out;
}
function spacingMeasureNode(node) {
  const l=spacingLayoutInfo(node), gaps=spacingCalculateGaps(node,node);
  return {
    id:node.id,name:node.name,type:node.type,width:spacingRound(node.width),height:spacingRound(node.height),
    layout:l,gaps,innerGaps:spacingCollectNestedGaps(node),
    innerPaddings:spacingCollectNestedPaddings(node).map(entry=>({
      name:entry.node.name,
      top:entry.layout.paddingTop,right:entry.layout.paddingRight,
      bottom:entry.layout.paddingBottom,left:entry.layout.paddingLeft
    })),
    children:spacingVisibleChildren(node).map(c=>({name:c.name,type:c.type,width:spacingRound(c.width),height:spacingRound(c.height)}))
  };
}
function postSelection() {
  const n=figma.currentPage.selection[0]||null;
  if(!n){figma.ui.postMessage({type:"selection",data:null,error:"Selecciona un frame, componente o instancia."});return;}
  if(!spacingIsFrameLike(n)){figma.ui.postMessage({type:"selection",data:null,error:"Selecciona un frame, componente, instancia o Component Set."});return;}
  figma.ui.postMessage({type:"spacing-selection",data:spacingMeasureNode(n)});
}


async function spacingLoadFonts(){
  await figma.loadFontAsync({family:"Inter",style:"Regular"});
  await figma.loadFontAsync({family:"Inter",style:"Medium"});
}
function spacingFills(color){return [{type:"SOLID",color}];}
function spacingRect(parent,x,y,w,h,color,radius=0,opacity=1){
  const n=figma.createRectangle(); n.name="Measurement mark";
  n.resize(Math.max(.8,w),Math.max(.8,h)); n.x=x;n.y=y;
  n.fills=spacingFills(color);n.strokes=[];n.cornerRadius=radius;n.opacity=opacity;parent.appendChild(n);return n;
}
// Measurement marks are true vector centerlines (not thin outlined rectangles).
// This keeps the dashed pattern on the measurement axis itself and prevents
// the double-edge/dotted artifact that appeared around narrow rectangles.
function spacingDashedMark(parent,x,y,w,h,color){
  const horizontal = Math.abs(w) >= Math.abs(h);
  const length = Math.max(1, horizontal ? Math.abs(w) : Math.abs(h));
  const vector = figma.createVector();
  vector.name = "Measurement mark";
  vector.vectorPaths = [{
    windingRule: "NONZERO",
    data: horizontal ? `M 0 0 L ${length} 0` : `M 0 0 L 0 ${length}`
  }];
  vector.x = x;
  vector.y = y;
  vector.fills = [];
  vector.strokes = [{type:"SOLID", color}];
  vector.strokeWeight = 1.5;
  vector.dashPattern = [4,3];
  vector.strokeCap = "ROUND";
  parent.appendChild(vector);
  return vector;
}
function spacingText(parent,str,x,y,size=10,color=SPACING_COLORS.spacingText,style="Medium"){
  const t=figma.createText();t.fontName={family:"Inter",style};t.fontSize=size;
  t.characters=str;t.fills=spacingFills(color);t.x=x;t.y=y;parent.appendChild(t);return t;
}
function spacingPill(parent,label,x,y,color){
  // A single semantic frame groups the label background and text, keeping
  // the label readable, selectable, and consistently above its measurement.
  const frame = figma.createFrame();
  frame.name = "Measurement label";
  frame.layoutMode = "NONE";
  frame.fills = spacingFills(color);
  frame.strokes = [];
  frame.cornerRadius = 7;
  frame.clipsContent = true;
  frame.opacity = 1;
  const t = figma.createText();
  t.name = "Measurement label text";
  t.fontName = {family:"Inter",style:"Medium"};
  t.fontSize = 11;
  t.characters = label;
  t.fills = spacingFills(SPACING_COLORS.white);
  const width = Math.max(64, t.width + 20);
  const height = 26;
  frame.resize(width,height);
  frame.x = x;
  frame.y = y;
  frame.appendChild(t);
  t.x = 10;
  t.y = Math.max(0,(height-t.height)/2);
  parent.appendChild(frame);
  return {width,height,node:frame};
}
function spacingHMeasure(parent,x1,x2,y,label,color,labelY=y-25,labelMode="center",labelXOverride=null){
  if(x2<x1){const v=x1;x1=x2;x2=v;}
  // The label is placed after the measurement mark, at its terminal end.
  spacingDashedMark(parent,x1,y,Math.max(1,x2-x1),0,color);
  spacingRect(parent,x1,y-3,1.5,7,color);spacingRect(parent,x2-1,y-3,1.5,7,color);
  const estimated=Math.max(54,label.length*5.8+16);
  const labelX=labelXOverride!==null?labelXOverride:labelMode==="left"?x1-estimated-10:labelMode==="center"?(x1+x2-estimated)/2:x2+10;
  spacingPill(parent,label,labelX,labelY,color);
}
function spacingVMeasure(parent,x,y1,y2,label,color,labelX=x+9,labelMode="right"){
  if(y2<y1){const v=y1;y1=y2;y2=v;}
  // Dashed vertical mark; its label follows the lower endpoint in layer order.
  spacingDashedMark(parent,x,y1,0,Math.max(1,y2-y1),color);
  spacingRect(parent,x-3.5,y1,7,1.5,color);spacingRect(parent,x-3.5,y2-1,7,1.5,color);
  const estimated=Math.max(54,label.length*5.8+16);
  const finalX=labelMode==="outside-left"?labelX-estimated-10:labelMode==="outside-right"?labelX+10:labelMode==="left"?x-estimated-10:x+10;
  const labelY=labelMode==="center"?(y1+y2-26)/2:labelMode==="outside-left"||labelMode==="outside-right"?(y1+y2-26)/2:y2+10;
  spacingPill(parent,label,finalX,labelY,color);
}
function spacingDrawPadding(parent,x,y,w,h,l,color,labelPrefix="padding",rootBounds=null){
  const top=l.paddingTop,right=l.paddingRight,bottom=l.paddingBottom,left=l.paddingLeft;
  const contentW=Math.max(1,w-left-right),contentH=Math.max(1,h-top-bottom);
  // Soft translucent bands make each measured padding region legible without obscuring content.
  const tint=0.16;
  if(top>0) spacingRect(parent,x,y,w,top,color,0,tint);
  if(bottom>0) spacingRect(parent,x,y+h-bottom,w,bottom,color,0,tint);
  if(left>0) spacingRect(parent,x,y+top,left,contentH,color,0,tint);
  if(right>0) spacingRect(parent,x+w-right,y+top,right,contentH,color,0,tint);
  // Cotas ancladas a los límites reales del contenedor y del área de contenido.
  const vx=x+Math.max(10,Math.min(w-10,left+Math.min(20,contentW/2)));
  const hy=y+Math.max(10,Math.min(h-10,top+Math.min(20,contentH/2)));
  const root=rootBounds||{x:0,y:0,w,h};
  // Padding labels sit in the exterior margin of the selected component.
  // The dimension lines remain attached to the actual padding boundaries.
  if(top>0) spacingVMeasure(parent,vx,y,y+top,spacingValueLabel(top),color,root.x,"outside-left");
  if(bottom>0) spacingVMeasure(parent,vx,y+h-bottom,y+h,spacingValueLabel(bottom),color,root.x,"outside-left");
  if(left>0) spacingHMeasure(parent,x,x+left,hy,spacingValueLabel(left),color,root.y-80,"center");
  if(right>0) spacingHMeasure(parent,x+w-right,x+w,hy,spacingValueLabel(right),color,root.y+h+8,"center");
}
function spacingDrawGap(parent,g,color,prefix,rootBounds){
  const label=spacingValueLabel(g.value);
  // Highlight the exact measured gap area with a subtle translucent fill.
  if(g.axis==="column") spacingRect(parent,g.crossStart,g.start,Math.max(1,g.crossEnd-g.crossStart),Math.max(1,g.end-g.start),color,0,0.18);
  else spacingRect(parent,g.start,g.crossStart,Math.max(1,g.end-g.start),Math.max(1,g.crossEnd-g.crossStart),color,0,0.18);
  if(g.axis==="column"){
    // A vertical gap gets its label beyond the selected component's right edge.
    spacingVMeasure(parent,g.x,g.start,g.end,label,color,rootBounds.x+rootBounds.w+10,"outside-right");
  } else {
    // A horizontal gap gets its label below the selected component.
    spacingHMeasure(parent,g.start,g.end,g.y,label,color,g.y-13,"center",rootBounds.x+rootBounds.w+10);
  }
}
function spacingCreateOverlay(node,opts,namePrefix=SPACING_MEASURE_PREFIX){
  const bounds=spacingBounds(node), l=spacingLayoutInfo(node);
  // El layer de DocBeat coincide exactamente con los límites del componente.
  // Las cotas se dibujan en coordenadas locales y pueden sobresalir del frame:
  // clipsContent=false es necesario para que Figma no recorte etiquetas y líneas externas.
  const w=bounds.w, h=bounds.h, ox=0, oy=0;
  const overlay=figma.createFrame();
  overlay.name=namePrefix + node.name;
  overlay.resize(w,h);overlay.x=bounds.x;overlay.y=bounds.y;
  overlay.fills=[];overlay.strokes=[];overlay.clipsContent=false;overlay.layoutMode="NONE";
  figma.currentPage.appendChild(overlay);
  // Link the page-level overlay to its source so it can follow moves/resizes
  // without becoming a child of (and altering) the documented component.
  overlay.setPluginData("docbeat.sourceNodeId", node.id);
  overlay.setPluginData("docbeat.options", JSON.stringify(opts || {}));
  overlay.setPluginData("docbeat.kind", namePrefix === SPACING_AUTO_PREFIX ? "auto" : "manual");

  if(opts.dimensions){
    // Dimensiones totales: ancho arriba y alto a la derecha, como en la referencia.
    spacingHMeasure(overlay,ox,ox+w,oy-22,spacingValueLabel(w),SPACING_COLORS.dimension,oy-48,"center");
    spacingVMeasure(overlay,ox+w+22,oy,oy+h,spacingValueLabel(h),SPACING_COLORS.dimension,ox+w+30,"right");
  }
  const rootBounds={x:ox,y:oy,w,h};
  if(opts.outerPadding && l.autoLayout) spacingDrawPadding(overlay,ox,oy,w,h,l,SPACING_COLORS.padding,"component padding",rootBounds);
  if(opts.childrenSpacing){
    spacingCalculateGaps(node,node).forEach(g=>spacingDrawGap(overlay,{...g,
      start:g.start+(g.axis==="column"?oy:ox),end:g.end+(g.axis==="column"?oy:ox),
      crossStart:g.crossStart+(g.axis==="column"?ox:oy),crossEnd:g.crossEnd+(g.axis==="column"?ox:oy),
      x:g.x+ox,y:g.y+oy,rootWidth:w,rootHeight:h
    },SPACING_COLORS.gap,"gap",rootBounds));
  }
  if(opts.innerGaps){
    spacingCollectNestedGaps(node).forEach(g=>spacingDrawGap(overlay,{...g,
      start:g.start+(g.axis==="column"?oy:ox),end:g.end+(g.axis==="column"?oy:ox),
      crossStart:g.crossStart+(g.axis==="column"?ox:oy),crossEnd:g.crossEnd+(g.axis==="column"?ox:oy),
      x:g.x+ox,y:g.y+oy,rootWidth:w,rootHeight:h
    },SPACING_COLORS.inner,"inner gap",rootBounds));
  }
  if(opts.innerPadding){
    // Nested container padding measures padding owned by nested Auto Layout containers
    // within the selected component; it must never repeat the root component padding.
    spacingCollectNestedPaddings(node).forEach(entry=>{
      const b=entry.box;
      spacingDrawPadding(overlay,b.x,b.y,b.w,b.h,entry.layout,SPACING_COLORS.innerPadding,`container padding · ${entry.node.name}`,rootBounds);
    });
  }
  // Keep the annotation layer above the documented component and prevent accidental edits.
  // Figma Plugin API still allows the plugin to update locked nodes programmatically.
  figma.currentPage.appendChild(overlay);
  overlay.locked = true;
  return overlay;
}

function postSpacingSelection() {
  const selected = figma.currentPage.selection;
  const n = selected.length === 1 && spacingIsSupportedSelection(selected[0]) && !spacingIsInsideMeasurementOverlay(selected[0]) ? selected[0] : null;
  if (!n) {
    const error = selected.length > 1
      ? "Selecciona un solo componente, frame o instancia para ver sus medidas."
      : selected.length
        ? "Selecciona un componente, frame o instancia para ver sus medidas."
        : "Selecciona un componente y activa una medida para mostrar sus guías.";
    figma.ui.postMessage({type:"spacing-selection", data:null, error});
    return;
  }
  figma.ui.postMessage({type:"spacing-selection", data:spacingMeasureNode(n)});
}
function spacingRemoveAutoOverlays() {
  const overlays = figma.currentPage.findAll(n =>
    n.type === "FRAME" && n.getPluginData("docbeat.kind") === "auto"
  );
  overlays.forEach(n => { try { n.remove(); } catch (_) {} });
}

// Measurement annotations live inside a page-level DocBeat overlay. Selecting
// one of their labels/marks must never be interpreted as selecting a new source
// component: otherwise the auto-measure flow replaces the overlay with a
// measurement of the label itself and the complete annotation set disappears.
function spacingIsInsideMeasurementOverlay(node) {
  let current = node;
  while (current) {
    if (current.type === "FRAME" &&
      (current.name.startsWith(SPACING_AUTO_PREFIX) || current.name.startsWith(SPACING_MEASURE_PREFIX) || current.getPluginData("docbeat.sourceNodeId"))) {
      return true;
    }
    current = current.parent;
  }
  return false;
}
function spacingSavedAutoOptions() {
  const saved = {dimensions:false,outerPadding:false,innerPadding:false,childrenSpacing:false,innerGaps:false};
  const overlays = figma.currentPage.findAll(n => n.type === "FRAME" && n.getPluginData("docbeat.kind") === "auto");
  for (const overlay of overlays) {
    try {
      const options = JSON.parse(overlay.getPluginData("docbeat.options") || "{}");
      for (const key of Object.keys(saved)) saved[key] = saved[key] || options[key] === true;
    } catch (_) {}
  }
  return saved;
}
async function spacingAutoMeasureSelection() {
  const request = ++spacingAutoSequence;
  const selected = figma.currentPage.selection;
  if (!Object.values(spacingAutoOptions).some(Boolean)) spacingAutoOptions = spacingSavedAutoOptions();
  // Automatic annotations are generated only for one explicit selection.
  const node = selected.length === 1 ? selected[0] : null;
  const eligible = node && spacingIsSupportedSelection(node) &&
    !spacingIsInsideMeasurementOverlay(node) &&
    !node.getPluginData("docbeat.sourceNodeId");

  if (!eligible) {
    const message = selected.length > 1
      ? "Las guías documentadas permanecen visibles. Selecciona un solo elemento para añadir más medidas."
      : selected.length
        ? "Las guías documentadas permanecen visibles. Selecciona un componente, frame o instancia para añadir medidas."
        : "Las guías documentadas permanecen visibles aunque no haya una selección activa.";
    figma.ui.postMessage({type:"auto-spacing-status",enabled:true,message});
    postAnnotations();
    return;
  }
  if (!Object.values(spacingAutoOptions).some(Boolean)) {
    figma.ui.postMessage({type:"auto-spacing-status",enabled:true,message:"Activa una medida para documentar este elemento."});
    postAnnotations();
    return;
  }

  const existing = figma.currentPage.findAll(n => n.type === "FRAME" &&
    n.getPluginData("docbeat.kind") === "auto" && n.getPluginData("docbeat.sourceNodeId") === node.id);
  if (existing.length) {
    figma.ui.postMessage({type:"auto-spacing-status",enabled:true,message:"Las medidas de «" + node.name + "» ya están documentadas."});
    postAnnotations();
    return;
  }
  try {
    await spacingLoadFonts();
    if (request !== spacingAutoSequence) return;
    const current = figma.currentPage.selection;
    if (current.length !== 1 || current[0].id !== node.id || node.removed) return;
    const existingAfterLoad = figma.currentPage.findAll(n => n.type === "FRAME" &&
      n.getPluginData("docbeat.kind") === "auto" && n.getPluginData("docbeat.sourceNodeId") === node.id);
    if (existingAfterLoad.length) { postAnnotations(); return; }
    spacingCreateOverlay(node, spacingAutoOptions, SPACING_AUTO_PREFIX);
    figma.ui.postMessage({
      type:"auto-spacing-status",
      enabled:true,
      message:"Mediciones actualizadas automáticamente para «" + node.name + "»."
    });
    postAnnotations();
  } catch (error) {
    if (request === spacingAutoSequence) {
      figma.ui.postMessage({
        type:"auto-spacing-status",
        enabled:true,
        error:true,
        message:"No se pudieron generar las mediciones automáticas: " +
          (error && error.message ? error.message : String(error))
      });
    }
  }
}
async function spacingRefreshAutoOverlays() {
  const request = ++spacingOptionsRefreshSequence;
  const hasOptions = Object.values(spacingAutoOptions).some(Boolean);
  const oldOverlays = figma.currentPage.findAll(n => n.type === "FRAME" && n.getPluginData("docbeat.kind") === "auto");
  const sources = new Map();
  for (const overlay of oldOverlays) {
    const sourceId = overlay.getPluginData("docbeat.sourceNodeId");
    const source = sourceId ? await figma.getNodeByIdAsync(sourceId) : null;
    if (source && !source.removed && spacingIsSupportedSelection(source)) sources.set(source.id, source);
  }
  if (hasOptions) {
    try { await spacingLoadFonts(); }
    catch (error) {
      figma.ui.postMessage({type:"auto-spacing-status",enabled:true,error:true,
        message:"No se pudieron actualizar las guías: " + (error && error.message ? error.message : String(error))});
      return;
    }
  }
  if (request !== spacingOptionsRefreshSequence) return;
  const selected = figma.currentPage.selection;
  if (selected.length === 1 && spacingIsSupportedSelection(selected[0]) && !spacingIsInsideMeasurementOverlay(selected[0])) {
    sources.set(selected[0].id, selected[0]);
  }
  spacingRemoveAutoOverlays();
  if (hasOptions) {
    for (const source of sources.values()) spacingCreateOverlay(source, spacingAutoOptions, SPACING_AUTO_PREFIX);
  }
  figma.ui.postMessage({type:"auto-spacing-status",enabled:true,message:hasOptions
    ? "Opciones aplicadas a las medidas documentadas."
    : "Todas las guías se quitaron porque no hay medidas activas."});
  postAnnotations();
}
let spacingLinkedRefreshRunning = false;
let spacingLinkedRefreshQueuedIds = new Set();
async function spacingRefreshLinkedOverlays(changedIds) {
  if (spacingLinkedRefreshRunning) {
    (changedIds || []).forEach(id => spacingLinkedRefreshQueuedIds.add(id));
    return;
  }
  spacingLinkedRefreshRunning = true;
  try {
    const ids = new Set(changedIds || []);
    if (!ids.size) return;
    const overlays = figma.currentPage.findAll(n => n.type === "FRAME" &&
      !!n.getPluginData("docbeat.sourceNodeId"));
    for (const overlay of overlays) {
      const sourceId = overlay.getPluginData("docbeat.sourceNodeId");
      if (!sourceId) continue;
      const source = await figma.getNodeByIdAsync(sourceId);
      if (!source || source.removed || !spacingIsFrameLike(source)) {
        overlay.remove();
        continue;
      }
      // Also react when a parent frame/group moves the source, or when one of
      // its descendants changes and therefore alters the measured gaps.
      let affected = ids.has(sourceId);
      if (!affected) {
        let ancestor = source.parent;
        while (ancestor && !affected) {
          if (ids.has(ancestor.id)) affected = true;
          ancestor = ancestor.parent;
        }
      }
      if (!affected) {
        for (const changedId of ids) {
          const changedNode = await figma.getNodeByIdAsync(changedId);
          let current = changedNode;
          while (current && !affected) {
            if (current.id === sourceId) affected = true;
            current = current.parent;
          }
          if (affected) break;
        }
      }
      if (!affected) continue;
      let opts = {};
      try { opts = JSON.parse(overlay.getPluginData("docbeat.options") || "{}"); } catch (_) {}
      const kind = overlay.getPluginData("docbeat.kind");
      const prefix = kind === "auto" ? SPACING_AUTO_PREFIX : SPACING_MEASURE_PREFIX;
      overlay.remove();
      spacingCreateOverlay(source, opts, prefix);
    }
    postAnnotations();
  } catch (error) {
    console.error("DocBeat: no se pudieron actualizar las mediciones vinculadas", error);
  } finally {
    spacingLinkedRefreshRunning = false;
    if (spacingLinkedRefreshQueuedIds.size) {
      const queuedIds = [...spacingLinkedRefreshQueuedIds];
      spacingLinkedRefreshQueuedIds.clear();
      spacingRefreshLinkedOverlays(queuedIds);
    }
  }
}

// Figma emits documentchange when a node is moved, resized, or its layout changes.
// In dynamic-page (incremental) mode, Figma requires all pages to be loaded
// before this document-level listener can be registered. Register only after
// loadAllPagesAsync resolves; otherwise Figma throws the incremental-mode error
// and linked measurements stop updating.
async function registerDocumentChangeListener() {
  try {
    await figma.loadAllPagesAsync();
    figma.on("documentchange", event => {
      const changedIds = (event.documentChanges || []).map(change => change.id).filter(Boolean);
      if (changedIds.length) spacingRefreshLinkedOverlays(changedIds);
    });
    const sourceIds = [...new Set(figma.currentPage.findAll(n => n.type === "FRAME" &&
      n.getPluginData("docbeat.sourceNodeId")).map(n => n.getPluginData("docbeat.sourceNodeId")))];
    if (sourceIds.length) {
      await spacingRefreshLinkedOverlays(sourceIds);
      figma.ui.postMessage({type:"auto-spacing-status",enabled:true,message:"Las mediciones guardadas se vincularon de nuevo con sus componentes."});
    }
    postAnnotations();
  } catch (error) {
    console.error("DocBeat: no se pudo activar la actualización automática de mediciones", error);
    figma.ui.postMessage({
      type: "auto-spacing-status",
      enabled: true,
      error: true,
      message: "No se pudo activar la actualización automática de mediciones: " +
        (error && error.message ? error.message : String(error))
    });
  }
}
registerDocumentChangeListener();

async function refreshAll() {
  await inspectSelection();
  postSpacingSelection();
  postAnnotations();
}
function postAnnotations() {
  const nodes = figma.currentPage.findAll(n =>
    n.type === "FRAME" &&
    (n.name.startsWith(SPACING_MEASURE_PREFIX) || n.name.startsWith(SPACING_AUTO_PREFIX) || n.getPluginData("docbeat.sourceNodeId"))
  );
  figma.ui.postMessage({type:"annotations", items:nodes.map(n=>{
    const sourceId=n.getPluginData("docbeat.sourceNodeId");
    const source=sourceId?figma.getNodeById(sourceId):null;
    let options={};
    try { options=JSON.parse(n.getPluginData("docbeat.options")||"{}"); } catch (_) {}
    const name=n.name.startsWith(SPACING_AUTO_PREFIX)?n.name.slice(SPACING_AUTO_PREFIX.length):
      n.name.startsWith(SPACING_MEASURE_PREFIX)?n.name.slice(SPACING_MEASURE_PREFIX.length):
      source && !source.removed?source.name:"Medición";
    return {id:n.id,name,width:Math.round(n.width),height:Math.round(n.height),kind:n.getPluginData("docbeat.kind"),options};
  })});
}
figma.on("selectionchange", () => {
  refreshAll();
  spacingAutoMeasureSelection();
});
refreshAll();
spacingAutoMeasureSelection();

figma.ui.onmessage = async (msg) => {
  if (!msg || !msg.type) return;
  if (msg.type === "refresh") {
    await refreshAll();
    await spacingAutoMeasureSelection();
    return;
  }
  if (msg.type === "auto-measure-setting") {
    if (msg.options && typeof msg.options === "object") {
      spacingAutoOptions = {
        dimensions: msg.options.dimensions === true,
        outerPadding: msg.options.outerPadding === true,
        innerPadding: msg.options.innerPadding === true,
        childrenSpacing: msg.options.childrenSpacing === true,
        innerGaps: msg.options.innerGaps === true
      };
    }
    await spacingRefreshAutoOverlays();
    return;
  }
  if (msg.type === "close") { figma.closePlugin(); return; }
  if (msg.type === "generate-frame") {
    const selected = figma.currentPage.selection;
    let selectedNode = selected.find(n => ["COMPONENT","COMPONENT_SET","INSTANCE"].includes(n.type));
    const target = selectedNode ? await resolveTarget(selectedNode) : null;
    if (!target || !target.source) {
      const message = "Selecciona un componente, conjunto de variantes o instancia para crear la ficha.";
      figma.notify(message);
      figma.ui.postMessage({ type: "documentation-status", message, error: true });
      return;
    }
    const defs = getDefinitions(target.source);
    const rawInstanceProps = target.instance ? (target.instance.componentProperties || {}) : {};
    const properties = Object.entries(defs).map(([key, def]) => {
      const type = def.type || "UNKNOWN";
      const current = rawInstanceProps[key];
      const desc = def.description ? {text:def.description,source:"figma"} : inferDescription(key,type);
      let values = Array.isArray(def.variantOptions) ? def.variantOptions.slice() : [];
      if (type === "VARIANT" && !values.length && target.set) values = variantValuesFromChildren(target.set,key);
      return {id:key,name:cleanPropertyName(key),rawName:key,type,defaultValue:def.defaultValue===undefined?null:def.defaultValue,currentValue:current?current.value:null,hasCurrentValue:!!current,values,preferredValues:serializePreferredValues(def),description:desc.text,descriptionSource:desc.source};
    });
    let nestedRoots=[];
    if (target.instance) nestedRoots=[{node:target.instance,variantName:""}];
    else if (target.set && !target.main) nestedRoots=getVariantChildren(target.set).map(variant=>({node:variant,variantName:variant.name||""}));
    else if (target.main) nestedRoots=[{node:target.main,variantName:""}];
    else if (target.node) nestedRoots=[{node:target.node,variantName:""}];
    const nestedInstanceGroups=await collectNestedInstanceGroups(nestedRoots);
    const variants=target.set?getVariantChildren(target.set).map(child=>({id:child.id,name:child.name,properties:child.variantProperties||{}})):[];
    const payload={component:serializeNodeInfo(target.source),mainComponent:target.main?serializeNodeInfo(target.main):null,componentSet:target.set?serializeNodeInfo(target.set):null,instance:target.instance?{id:target.instance.id,name:target.instance.name}:null,nestedInstanceGroups,properties,variants};
    try { await createDocumentationFrame(payload); }
    catch(error){
      const message = "No se pudo crear la ficha: " + (error && error.message ? error.message : error);
      figma.notify(message,{error:true});
      figma.ui.postMessage({ type: "documentation-status", message, error: true });
      console.error(error);
    }
    return;
  }
  if (msg.type === "measure") {
    const n=figma.currentPage.selection.find(node=>spacingIsFrameLike(node));
    if(!n){figma.notify("Selecciona un frame, componente, instancia o Component Set antes de medir.",{error:true});return;}
    try {
      await spacingLoadFonts();
      const overlay=spacingCreateOverlay(n,msg.options||{});
      // Keep the source component selected; the overlay is a separate page-level frame.
      figma.viewport.scrollAndZoomIntoView([n,overlay]);
      figma.notify("Mediciones creadas en el lienzo.");
      postAnnotations();
    } catch(e){figma.notify("No se pudieron crear las mediciones: "+(e.message||e),{error:true});}
    return;
  }
  if (msg.type === "delete-measurements") {
    const ids=msg.ids||[];
    let removed=0;
    for(const id of ids){
      const node=await figma.getNodeByIdAsync(id);
      if(node && node.type==="FRAME" &&
        (node.name.startsWith(SPACING_MEASURE_PREFIX) || node.name.startsWith(SPACING_AUTO_PREFIX) || node.getPluginData("docbeat.sourceNodeId"))){
        node.remove();removed++;
      }
    }
    figma.notify(removed?`Se eliminaron ${removed} mediciones.`:"No hay mediciones seleccionadas para eliminar.");
    postAnnotations();
    return;
  }
  if (msg.type === "export-json") { figma.ui.postMessage({type:"export-ready"}); return; }
};
