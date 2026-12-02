const threadStatuses = ["已埋设","推进中","已兑现","废弃"];
const threadTypes = ["叙事问题","伏笔","误导","转折","逆转","高危时刻"];
const splitNames = value => [...new Set(value.split(/[、，,；;\n]+/).map(name => name.trim()).filter(Boolean))];
const personName = person => person.name.split(/\s*[/／（(]\s*/)[0].trim();
const plotline = scene => scene.plotline.trim() || "主线";
const sceneTitle = (scene, index = data.scenes.indexOf(scene)) => scene.title.trim() || `未命名场景 ${index + 1}`;
const isOpenThread = thread => !["已兑现","废弃"].includes(thread.status);
let currentView = "north";
let sceneTab = "detail";
let threadTab = "list";
let boardMode = "plot";
let boardActOverrides = new Map();
let canvasViewport = {x:0,y:0,scale:1};
let canvasSelection = "";
let canvasProject = "";
let coachSession = null;
let renderedProject = "";

function node(tag, content = "", className = "") {
  const result = document.createElement(tag);
  result.className = className;
  result.textContent = content;
  return result;
}

function action(label, run, className = "secondary") {
  const button = node("button", label, className);
  button.type = "button";
  button.addEventListener("click", run);
  return button;
}

function labeled(label, control) {
  const wrapper = node("label", label);
  wrapper.append(control);
  return wrapper;
}

function options(control, values, selected = "", placeholder = "") {
  if (placeholder) control.add(new Option(placeholder, ""));
  for (const value of [...new Set([...values, ...(selected && !values.includes(selected) ? [selected] : [])])]) {
    control.add(new Option(value, value));
  }
  control.value = selected;
}

function selectTab(kind, selected, paint = true) {
  if (kind === "scene") {
    if (selected !== sceneTab) resetCanvasViewport();
    sceneTab = selected;
  } else {
    threadTab = selected;
  }
  for (const button of document.querySelectorAll(`#${kind}-tabs button`)) {
    button.setAttribute("aria-pressed", String(button.dataset.tab === selected));
  }
  if (paint) (kind === "scene" ? renderScenes : renderThreads)();
}

function openSource(kind, itemId = "") {
  const views = {scene:"scenes", person:"people", thread:"tension", beat:"structure", north:"north"};
  if (kind === "scene") selectTab("scene", "detail", false);
  if (kind === "thread") selectTab("thread", "list", false);
  showView(views[kind]);
  const element = itemId ? document.getElementById(`${kind}-${itemId}`) : document.getElementById(views[kind]);
  element?.scrollIntoView({block:"start"});
  element?.querySelector("textarea, input, select")?.focus({preventScroll:true});
}

function renderAll() {
  if (data.id !== renderedProject) {
    boardActOverrides = new Map();
    coachSession = null;
    resetCanvasViewport();
    renderedProject = data.id;
  }
  renderStructure();
  document.querySelectorAll("#beats .beat-card").forEach((card, index) => card.id = `beat-${index}`);
  renderPeople();
  renderTraitLibrary();
  renderRevision();
  if (currentView === "scenes") renderScenes();
  if (currentView === "tension") renderThreads();
  if (currentView === "revision") renderValidation();
  if (currentView === "print-preview") renderPrintPreview();
  if (currentView === "coach") renderCoach();
}

function renderPersonTraits(card, person) {
  const container = card.querySelector(".person-traits");
  const hint = card.querySelector(".need-hint");
  container.replaceChildren(node("h4", "人设特质"), node("p", "建议选 2–3 个积极、1–2 个消极特质。"));
  hint.hidden = !person.fatalFlaw;
  hint.textContent = person.fatalFlaw ? `致命缺陷「${person.fatalFlaw}」会妨碍人物满足 Need。检查两者能否通过行动关联起来。` : "";
  for (const [field, label] of [["positiveTraits","积极特质"],["negativeTraits","消极特质"]]) {
    const group = node("div", "", "trait-group");
    const chips = node("div", "", "view-controls");
    for (const name of person[field]) {
      const chip = node("span", name, name === person.fatalFlaw ? "trait-chip fatal" : "trait-chip");
      if (field === "negativeTraits") {
        const star = action(name === person.fatalFlaw ? "★" : "☆", () => {
          person.fatalFlaw = person.fatalFlaw === name ? "" : name;
          persist();
          renderPersonTraits(card, person);
        });
        star.setAttribute("aria-label", `${name} · ${name === person.fatalFlaw ? "取消" : "标为"}致命缺陷`);
        chip.append(star);
      }
      const remove = action("×", () => {
        person[field] = person[field].filter(item => item !== name);
        if (field === "negativeTraits" && person.fatalFlaw === name) person.fatalFlaw = "";
        persist();
        renderPersonTraits(card, person);
      });
      remove.setAttribute("aria-label", `移除${name}`);
      chip.append(remove);
      chips.append(chip);
    }
    const form = node("form", "", "view-controls trait-form");
    const input = node("input");
    input.setAttribute("aria-label", `自定义${label}`);
    input.placeholder = "自定义特质";
    input.maxLength = 60;
    const add = node("button", "添加", "secondary");
    add.type = "submit";
    form.addEventListener("submit", event => {
      event.preventDefault();
      const name = input.value.trim();
      if (!name || person[field].includes(name)) return;
      person[field].push(name);
      persist();
      renderPersonTraits(card, person);
    });
    form.append(input, add);
    group.append(node("strong", label), chips, form);
    container.append(group);
  }
  const selected = new Set([...person.positiveTraits, ...person.negativeTraits]);
  const opposites = traitOpposites.filter(pair => pair.every(name => selected.has(name)));
  if (opposites.length) container.append(node("p", `特质拉扯 · ${opposites.map(pair => pair.join(" / ")).join("、")}。可以写人物在两者间摇摆的时刻。`, "source-note"));
}

function renderTraitLibrary() {
  const people = $("#trait-person");
  const selected = people.value;
  people.replaceChildren();
  data.people.forEach(person => people.add(new Option(person.name || "未命名人物", person.id)));
  if (data.people.some(person => person.id === selected)) people.value = selected;
  const positive = traitIndex.filter(([, , , field]) => field === "positiveTraits").length;
  $("#trait-count").textContent = `积极 ${positive} · 消极 ${traitIndex.length - positive} · 待核对 1`;
  renderTraitResults();
}

function renderTraitResults() {
  const list = $("#trait-results");
  const query = $("#trait-query").value.trim().toLowerCase();
  const category = $("#trait-filter").value;
  const person = data.people.find(item => item.id === $("#trait-person").value);
  list.replaceChildren();
  for (const [english, chinese, prompt, field, gloss] of [...traitIndex, disputedTrait]) {
    if ((category && category !== field) || !`${english} ${chinese}`.toLowerCase().includes(query)) continue;
    const pending = english === disputedTrait[0];
    const card = node("details", "", "trait-entry");
    card.append(node("summary", `${chinese} · ${english}${pending ? " · 待核对" : ""}`),
      node("p", `${gloss}。`),
      node("p", `行为表现 · ${prompt}`));
    if (pending) {
      card.append(node("p", "作者公开索引列有这一项，Muse 交接文档写明移除。等待确认，可自行输入自定义词。", "source-note"));
    } else if (person) {
      const button = action(person[field].includes(chinese) ? "已添加" : "添加到所选人物", () => {
        person[field].push(chinese);
        persist();
        const personCard = document.getElementById("person-" + person.id);
        if (personCard) renderPersonTraits(personCard, person);
        button.disabled = true;
        button.textContent = "已添加";
      });
      button.disabled = person[field].includes(chinese);
      card.append(button);
    }
    list.append(card);
  }
  if (!list.childElementCount) list.append(node("p", "没有匹配的特质，可以在人物卡添加自定义词。"));
}

function scenePeople(scene) {
  const names = splitNames(scene.characters);
  return data.people.filter(person => names.includes(personName(person)) || names.includes(person.name));
}

function peopleReference(container, scene) {
  container.replaceChildren();
  for (const person of scenePeople(scene)) {
    const details = node("details", "", "person-reference");
    details.append(node("summary", person.name), node("p", `Want · ${person.want || "待填写"}`), node("p", `Need · ${person.need || "待填写"}`),
      action("打开人物卡", () => openSource("person", person.id)));
    container.append(details);
  }
}

function renderScenes() {
  const list = $("#scene-list");
  const alternate = $("#scene-alternate");
  list.hidden = sceneTab !== "detail";
  alternate.hidden = sceneTab === "detail";
  $("#no-scenes").hidden = Boolean(data.scenes.length) || sceneTab === "canvas";
  if (sceneTab !== "detail") {
    list.replaceChildren();
    if (sceneTab === "outline") renderOutline(alternate);
    if (sceneTab === "grid") renderGrid(alternate);
    if (sceneTab === "board") renderSceneBoard(alternate);
    if (sceneTab === "canvas") renderCanvas(alternate);
    return;
  }
  alternate.replaceChildren();
  const template = $("#scene-template");
  list.replaceChildren(...data.scenes.map((scene, index) => {
    const card = template.content.firstElementChild.cloneNode(true);
    card.id = "scene-" + scene.id;
    card.querySelector(".ordinal").textContent = `第 ${index + 1} 场`;
    options(card.querySelector('[data-field="beat"]'), beatDefs.map(([,name]) => name), scene.beat, "暂不关联");
    options(card.querySelector('[data-field="circle"]'), circleDefs, scene.circle, "暂不关联");
    const reference = card.querySelector(".scene-people-reference");
    peopleReference(reference, scene);
    bindFields(card, scene, input => {
      if (input.dataset.field === "characters") peopleReference(reference, scene);
    });
    card.querySelector(".move-up").disabled = index === 0;
    card.querySelector(".move-down").disabled = index === data.scenes.length - 1;
    wireOrder(card, data.scenes, index, renderScenes, () => {
      data.threads.forEach(thread => thread.linkedSceneIds = thread.linkedSceneIds.filter(link => link !== scene.id));
      delete data.canvasPositions[`scene:${scene.id}`];
      boardActOverrides.delete(scene.id);
    });
    return card;
  }));
}

function tableFor(container, headers) {
  const wrapper = node("div", "", "table-scroll");
  const table = node("table", "", "workbench-table");
  const head = table.createTHead().insertRow();
  for (const name of headers) {
    const cell = node("th", name);
    cell.scope = "col";
    head.append(cell);
  }
  wrapper.append(table);
  container.append(wrapper);
  return table.createTBody();
}

function renderOutline(container) {
  container.replaceChildren(node("p", "可直接编辑表格。相邻场景改变同一件事时，可以回到详细卡片核对。", "source-note"));
  if (!data.scenes.length) return;
  const columns = [["标题","title"],["出场人物","characters"],["时间 / 地点","setting"],["目标","goal"],["本场变化","change"]];
  const body = tableFor(container, ["顺序", ...columns.map(([label]) => label)]);
  data.scenes.forEach((scene, index) => {
    const row = body.insertRow();
    row.insertCell().append(action(String(index + 1), () => openSource("scene", scene.id)));
    for (const [label, field] of columns) {
      const input = node(field === "goal" || field === "change" ? "textarea" : "input");
      input.value = scene[field];
      input.setAttribute("aria-label", `第 ${index + 1} 场 ${label}`);
      input.addEventListener("input", () => { scene[field] = input.value; persist(); });
      row.insertCell().append(input);
    }
  });
}

function renderGrid(container) {
  container.replaceChildren(node("p", "一格代表一个人物在一场戏中的出场记录。参考 Wavemaker Cards 的规划网格。", "source-note"));
  if (!data.scenes.length) return;
  const named = [...new Set([...data.people.map(personName).filter(Boolean), ...data.scenes.flatMap(scene => splitNames(scene.characters)).map(name => personName({name}))])];
  const body = tableFor(container, ["人物", ...data.scenes.map(sceneTitle)]);
  for (const name of named) {
    const row = body.insertRow();
    const header = node("th", name);
    header.scope = "row";
    row.append(header);
    for (const scene of data.scenes) {
      const present = splitNames(scene.characters).some(value => personName({name:value}) === name);
      const cell = row.insertCell();
      if (present) cell.append(action("●", () => openSource("scene", scene.id)));
      else cell.textContent = "—";
    }
  }
}

function attachDrop(target, type, receive) {
  target.addEventListener("dragover", event => {
    if (event.dataTransfer.types.includes(type)) event.preventDefault();
  });
  target.addEventListener("drop", event => {
    const item = event.dataTransfer.getData(type);
    if (!item) return;
    event.preventDefault();
    event.stopPropagation();
    receive(item);
  });
}

function draggable(element, type, itemId) {
  element.draggable = true;
  element.addEventListener("dragstart", event => {
    event.dataTransfer.setData(type, itemId);
    event.dataTransfer.effectAllowed = "move";
  });
}

function absenceGaps(occurrences, threshold = 5) {
  const gaps = [];
  for (const [name, indices] of occurrences) {
    for (let p = 0; p < indices.length; p++) {
      const from = indices[p] + 1;
      const end = indices[p + 1] ?? data.scenes.length;
      if (end - from >= threshold) gaps.push({name, from, end});
    }
  }
  return gaps;
}

function sceneOccurrences(namesFor) {
  const occurrences = new Map();
  data.scenes.forEach((scene, index) => {
    for (const name of new Set(namesFor(scene))) {
      if (!occurrences.has(name)) occurrences.set(name, []);
      occurrences.get(name).push(index);
    }
  });
  return occurrences;
}

function orderedScenes() {
  return data.scenes.map((scene, index) => {
    const sequence = Number(scene.storyOrder);
    return {scene, index, order:scene.storyOrder.trim() && Number.isInteger(sequence) && sequence > 0 ? sequence : index + 1};
  }).sort((a, b) => a.order - b.order || a.index - b.index);
}

function moveScene(scene, beforeId, lane) {
  const from = data.scenes.indexOf(scene);
  if (boardMode === "act") {
    if (lane) boardActOverrides.set(scene.id, lane);
    // Within a lane, a drag reorders reading order. Moving between acts leaves the beat intact.
  }
  if (boardMode === "plot" && lane) scene.plotline = lane === "主线" ? "" : lane;
  if (scene.id !== beforeId) {
    data.scenes.splice(from, 1);
    const before = data.scenes.findIndex(item => item.id === beforeId);
    data.scenes.splice(before < 0 ? data.scenes.length : before, 0, scene);
  }
  persist();
  renderSceneBoard($("#scene-alternate"));
}

function shiftScene(scene, offset) {
  const from = data.scenes.indexOf(scene);
  const next = from + offset;
  if (next < 0 || next >= data.scenes.length) return;
  [data.scenes[from], data.scenes[next]] = [data.scenes[next], data.scenes[from]];
  persist();
  renderSceneBoard($("#scene-alternate"));
}

function renderSceneBoard(container) {
  container.replaceChildren();
  const picker = node("select");
  const modes = [["plot","情节线泳道"],["act","按幕分列"],["people","人物泳道"],["time","双时间线"]];
  modes.forEach(([value, label]) => picker.add(new Option(label,value)));
  picker.value = boardMode;
  picker.addEventListener("change", () => { boardMode = picker.value; renderSceneBoard(container); });
  container.append(labeled("场景板分组", picker));
  if (boardMode === "time") {
    container.append(node("p", "故事时间按正整数排序，留空时沿用阅读顺序；相同序号按阅读顺序排列。", "source-note"));
  }
  if (boardMode === "act") container.append(node("p", "跨幕拖动只调整当前看板的分组，节拍字段在详细卡片里编辑。", "source-note"));
  const chart = node("div");
  container.append(chart);
  renderCharge(chart);
  if (!data.scenes.length) return;
  const type = "application/x-workbench-scene";
  const lanes = node("div", "", boardMode === "act" ? "board-lanes act-lanes" : "board-lanes");
  const acts = ["第一幕","第二幕","第三幕","未标注"];
  const sceneAct = scene => boardActOverrides.get(scene.id) || beatDefs.find(([,name]) => name === scene.beat)?.[0] || acts[3];
  const plotNames = [...new Set(["主线", ...data.scenes.map(plotline)])];
  const characters = scene => splitNames(scene.characters).map(name => personName({name}));
  const timeline = boardMode === "time" ? orderedScenes() : [];
  const timeOrder = new Map(timeline.map(item => [item.index, item.order]));
  const lanesFor = {
    plot:() => {
      const entries = sceneOccurrences(scene => [plotline(scene)]);
      return plotNames.map(name => [name, entries.get(name) || []]);
    },
    act:() => acts.map(act => [act, data.scenes.flatMap((scene,index) => sceneAct(scene) === act ? [index] : [])]),
    people:() => [...sceneOccurrences(scene => characters(scene).length ? characters(scene) : ["未填写人物"])],
    time:() => [["阅读顺序", data.scenes.map((_, index) => index)], ["故事时间", timeline.map(item => item.index)]]
  };
  const groups = lanesFor[boardMode]();
  const gaps = boardMode === "plot" || boardMode === "people" ? absenceGaps(groups) : [];

  for (const [lane, indices] of groups) {
    const section = node("section", "", "board-lane");
    section.append(node("h3", lane));
    const cards = node("div", "", "board-cards");
    const onDrop = (itemId, targetId) => {
      const item = data.scenes.find(scene => scene.id === itemId);
      if (!item || (boardMode === "time" && lane === "故事时间")) return;
      if (boardMode === "act" && sceneAct(item) !== lane) {
        boardActOverrides.set(itemId, lane);
        renderSceneBoard(container);
        return;
      }
      moveScene(item, targetId, lane);
    };
    const allowDrag = !(boardMode === "time" && lane === "故事时间");
    if (allowDrag) attachDrop(cards, type, itemId => onDrop(itemId, ""));
    for (const index of indices) {
      const scene = data.scenes[index];
      const card = node("article", "", "board-card");
      const prefix = boardMode === "time" && lane === "故事时间" ? `故事时间 ${timeOrder.get(index)} · ` : "";
      card.append(node("small", `${prefix}第 ${index + 1} 场 ${scene.charge || ""}`),
        action(sceneTitle(scene), () => openSource("scene", scene.id), "board-title"));
      if (scene.change || scene.synopsis) card.append(node("p", scene.change || scene.synopsis));
      const controls = node("div", "", "view-controls");
      if (allowDrag) {
        draggable(card, type, scene.id);
        attachDrop(card, type, itemId => onDrop(itemId, scene.id));
        const up = action("前移", () => shiftScene(scene, -1));
        const down = action("后移", () => shiftScene(scene, 1));
        up.disabled = !index;
        down.disabled = index === data.scenes.length - 1;
        controls.append(up, down);
      }
      if (boardMode === "plot" || boardMode === "act") {
        const change = node("select");
        const values = boardMode === "plot" ? [...plotNames] : acts;
        const custom = "另填情节线…";
        if (boardMode === "plot") values.push(custom);
        options(change, values, lane);
        change.setAttribute("aria-label", boardMode === "plot" ? "移到情节线" : "临时移到幕");
        change.addEventListener("change", () => {
          if (boardMode === "plot") {
            const next = change.value === custom ? prompt("情节线名称", "") : change.value;
            if (!next?.trim()) {change.value = lane; return;}
            scene.plotline = next.trim() === "主线" ? "" : next.trim();
            persist();
          } else {
            boardActOverrides.set(scene.id, change.value);
          }
          renderSceneBoard(container);
        });
        controls.append(change);
      }
      card.append(controls);
      cards.append(card);
      for (const gap of gaps.filter(gap => gap.name === lane && gap.from === index + 1)) {
        cards.append(node("p", `${boardMode === "plot" ? "线" : "人物"}已消失 ${gap.end - gap.from} 场`, "board-gap"));
      }
    }
    if (!indices.length) cards.append(node("p", "暂无场景", "board-gap"));
    section.append(cards);
    lanes.append(section);
  }
  container.append(lanes);
}

function renderThreads() {
  const list = $("#thread-list");
  const board = $("#thread-board");
  list.hidden = threadTab !== "list";
  board.hidden = threadTab !== "board";
  $("#no-threads").hidden = Boolean(data.threads.length);
  if (threadTab === "board") {
    list.replaceChildren();
    renderThreadBoard(board);
    return;
  }
  board.replaceChildren();
  const template = $("#thread-template");
  list.replaceChildren(...data.threads.map((thread, index) => {
    const card = template.content.firstElementChild.cloneNode(true);
    card.id = "thread-" + thread.id;
    card.querySelector(".ordinal").textContent = `线索 ${index + 1}`;
    optionsForThread(card, thread);
    bindFields(card, thread);
    card.querySelector(".remove").addEventListener("click", () => {
      data.threads.splice(index, 1);
      delete data.canvasPositions["thread:" + thread.id];
      persist();
      renderThreads();
    });
    renderSceneLinks(card.querySelector(".thread-links div"), thread);
    return card;
  }));
}

function optionsForThread(card, thread) {
  for (const [field, values] of [["type",threadTypes],["status",threadStatuses]]) {
    const select = card.querySelector(`[data-field="${field}"]`);
    select.replaceChildren();
    options(select, values, thread[field], "未标注");
  }
}

function renderSceneLinks(container, thread, changed) {
  container.replaceChildren();
  if (!data.scenes.length) container.append(node("p", "添加场景后即可关联。"));
  data.scenes.forEach((scene, index) => {
    const check = node("input");
    check.type = "checkbox";
    check.checked = thread.linkedSceneIds.includes(scene.id);
    check.addEventListener("change", () => {
      if (check.checked) thread.linkedSceneIds.push(scene.id);
      else thread.linkedSceneIds = thread.linkedSceneIds.filter(item => item !== scene.id);
      persist();
      changed?.();
    });
    const label = labeled(`${index + 1}. ${sceneTitle(scene)}`, check);
    label.className = "link-check";
    container.append(label);
  });
}

function renderThreadBoard(container) {
  container.replaceChildren();
  const lanes = node("div", "", "board-lanes thread-lanes");
  const type = "application/x-workbench-thread";
  const changeStatus = (thread, status) => {
    thread.status = status;
    persist();
    renderThreadBoard(container);
  };
  const groups = data.threads.some(thread => !threadStatuses.includes(thread.status)) ? [...threadStatuses, "未标注"] : threadStatuses;
  for (const status of groups) {
    const lane = node("section", "", "board-lane");
    const cards = node("div", "", "board-cards");
    lane.append(node("h3", status), cards);
    if (status !== "未标注") attachDrop(lane, type, itemId => {
      const thread = data.threads.find(item => item.id === itemId);
      if (thread) changeStatus(thread, status);
    });
    const threads = data.threads.filter(thread => status === "未标注" ? !threadStatuses.includes(thread.status) : thread.status === status);
    for (const thread of threads) {
      const card = node("article", "", "board-card");
      const select = node("select");
      options(select, threadStatuses, thread.status, "未标注");
      select.setAttribute("aria-label", "调整线索状态");
      select.addEventListener("change", () => {if (select.value) changeStatus(thread, select.value);});
      card.append(action(thread.question || "未命名线索", () => openSource("thread", thread.id), "board-title"), node("p", thread.type), select);
      draggable(card, type, thread.id);
      cards.append(card);
    }
    lanes.append(lane);
  }
  container.append(lanes);
}

function resetCanvasViewport() {
  canvasViewport = {x:0,y:0,scale:1};
  canvasSelection = "";
  canvasProject = "";
}

function canvasNodes(organize = false) {
  const nodes = [];
  function add(key, type, title, summary, itemId, x, y) {
    const saved = organize ? null : data.canvasPositions[key];
    nodes.push({key, type, title, summary, itemId, x:saved?.x ?? x, y:saved?.y ?? y});
  }
  add("north", "north", "北极星", data.north.storyQuestion || data.north.premise, "", 24, 300);
  data.people.forEach((person, index) => add("person:" + person.id, "person", person.name || "未命名人物", person.want, person.id, 270 + index * 226, 20));
  data.structure.beats.forEach((note, index) => {
    if (note.trim()) add("beat:" + index, "beat", beatDefs[index][1], note, index, 270 + index * 226, 165);
  });
  data.scenes.forEach((scene, index) => add("scene:" + scene.id, "scene", sceneTitle(scene), scene.change || scene.synopsis, scene.id, 270 + index % 5 * 226, 320 + Math.floor(index / 5) * 145));
  const threadTop = 465 + Math.ceil(data.scenes.length / 5) * 145;
  data.threads.forEach((thread, index) => add("thread:" + thread.id, "thread", thread.question || "未命名线索", thread.status, thread.id, 270 + index % 5 * 226, threadTop + Math.floor(index / 5) * 145));
  return nodes;
}

function canvasEdges() {
  const edges = [];
  const first = data.scenes[0];
  if (first) edges.push(["north", "scene:" + first.id, false]);
  data.scenes.forEach((scene, index) => {
    const next = data.scenes[index + 1];
    if (next) edges.push(["scene:" + scene.id, "scene:" + next.id, !scene.decision.trim()]);
    scenePeople(scene).forEach(person => edges.push(["person:" + person.id, "scene:" + scene.id, false]));
    const beat = beatDefs.findIndex(([, name]) => scene.beat === name);
    if (beat >= 0 && data.structure.beats[beat].trim()) edges.push(["beat:" + beat, "scene:" + scene.id, false]);
  });
  data.threads.forEach(thread => thread.linkedSceneIds.forEach(sceneId => edges.push(["thread:" + thread.id, "scene:" + sceneId, false])));
  return edges;
}

function canvasDetails(detail, selected, reload) {
  if (!selected) {
    detail.replaceChildren(node("p", "点选一个节点查看来源。", "source-note"));
    return;
  }
  detail.replaceChildren(node("h3", selected.title));
  if (selected.type === "person") {
    const person = data.people.find(person => person.id === selected.itemId);
    detail.append(node("p", `Want · ${person.want || "待填写"}`), node("p", `Need · ${person.need || "待填写"}`));
  } else if (selected.type === "scene") {
    if (selected.summary) detail.append(node("p", selected.summary));
    const scene = data.scenes.find(scene => scene.id === selected.itemId);
    const references = node("div");
    peopleReference(references, scene);
    detail.append(references);
  } else if (selected.summary) {
    detail.append(node("p", selected.summary));
  }
  if (selected.type === "thread") {
    const thread = data.threads.find(thread => thread.id === selected.itemId);
    const links = node("div");
    detail.append(node("h4", "关联场景"), links);
    renderSceneLinks(links, thread, reload);
  }
  detail.append(action("前往编辑", () => openSource(selected.type, String(selected.itemId))));
}

function renderCanvas(container) {
  container.replaceChildren();
  const controls = node("div", "", "view-controls");
  const viewport = node("div", "", "canvas-viewport");
  const world = node("div", "", "canvas-world");
  const map = node("canvas", "", "canvas-map");
  map.width = 172;
  map.height = 104;
  map.setAttribute("aria-label", "小地图，点击定位");
  const detail = node("aside", "", "canvas-detail workbench-panel");
  const lines = node("canvas", "", "canvas-lines");
  lines.setAttribute("aria-hidden", "true");
  world.append(lines);
  viewport.append(world, map);
  container.append(controls, viewport, detail);
  const nodes = canvasNodes();
  const byKey = new Map(nodes.map(item => [item.key, item]));
  const elements = new Map();
  const edges = canvasEdges();
  const typeNames = {north:"方向",person:"人物",scene:"场景",thread:"线索",beat:"节拍"};
  const bounds = () => ({
    left:Math.min(0, ...nodes.map(item => item.x)) - 24,
    top:Math.min(0, ...nodes.map(item => item.y)) - 24,
    right:Math.max(700, ...nodes.map(item => item.x + 224)) + 24,
    bottom:Math.max(450, ...nodes.map(item => item.y + 114)) + 24
  });
  const scaleLabel = node("span", "", "source-note");
  if (canvasProject !== data.id) {
    const {left, top} = bounds();
    canvasViewport.x = -left + 12;
    canvasViewport.y = -top + 12;
    canvasProject = data.id;
  }
  function currentPosition(item) {
    const element = elements.get(item.key);
    return {x:item.x + element.offsetWidth / 2, y:item.y + element.offsetHeight / 2};
  }
  function draw() {
    const state = canvasViewport;
    world.style.transform = `translate(${state.x}px, ${state.y}px) scale(${state.scale})`;
    scaleLabel.textContent = `${Math.round(state.scale * 100)}%`;
    // Draw edges at viewport resolution, even when distant nodes make the world large.
    const width = Math.max(1, viewport.clientWidth);
    const height = Math.max(1, viewport.clientHeight);
    lines.width = width;
    lines.height = height;
    lines.style.transform = `translate(${-state.x / state.scale}px, ${-state.y / state.scale}px) scale(${1 / state.scale})`;
    const drawing = lines.getContext("2d");
    const screen = point => ({x:point.x * state.scale + state.x, y:point.y * state.scale + state.y});
    for (const [from, to, broken] of edges) {
      if (!byKey.has(from) || !byKey.has(to)) continue;
      const a = screen(currentPosition(byKey.get(from)));
      const b = screen(currentPosition(byKey.get(to)));
      drawing.strokeStyle = broken ? "#b54040" : "#788e87";
      drawing.lineWidth = broken ? 2 : 1.4;
      drawing.setLineDash(broken ? [6, 5] : []);
      drawing.beginPath();
      drawing.moveTo(a.x, a.y);
      drawing.lineTo(b.x, b.y);
      drawing.stroke();
    }
    const {left, top, right, bottom} = bounds();
    const overview = map.getContext("2d");
    const factor = Math.min(map.width / (right - left), map.height / (bottom - top));
    const mx = x => (x - left) * factor;
    const my = y => (y - top) * factor;
    overview.clearRect(0, 0, map.width, map.height);
    for (const item of nodes) {
      overview.fillStyle = item.key === canvasSelection ? "#b56b33" : "#52776b";
      overview.fillRect(mx(item.x), my(item.y), Math.max(3, 186 * factor), Math.max(3, 66 * factor));
    }
    overview.strokeStyle = "#8a4e26";
    overview.strokeRect(mx(-state.x / state.scale), my(-state.y / state.scale), width / state.scale * factor, height / state.scale * factor);
    map.onclick = event => {
      state.x = width / 2 - (left + event.offsetX * map.width / map.clientWidth / factor) * state.scale;
      state.y = height / 2 - (top + event.offsetY * map.height / map.clientHeight / factor) * state.scale;
      draw();
    };
  }
  function zoom(next, x = viewport.clientWidth / 2, y = viewport.clientHeight / 2) {
    const state = canvasViewport;
    const scale = Math.min(2, Math.max(.25, next));
    state.x = x - (x - state.x) / state.scale * scale;
    state.y = y - (y - state.y) / state.scale * scale;
    state.scale = scale;
    draw();
  }
  function select(item) {
    canvasSelection = item.key;
    for (const [key, element] of elements) element.setAttribute("aria-pressed", String(key === item.key));
    canvasDetails(detail, item, () => renderCanvas(container));
    draw();
  }
  for (const item of nodes) {
    const button = action("", () => select(item), `canvas-node canvas-${item.type}`);
    button.dataset.node = item.key;
    button.setAttribute("aria-pressed", String(item.key === canvasSelection));
    button.append(node("small", typeNames[item.type]), node("strong", item.title));
    if (item.type === "thread") {
      const thread = data.threads.find(thread => thread.id === item.itemId);
      if (isOpenThread(thread) && !thread.linkedSceneIds.some(sceneId => byKey.has("scene:" + sceneId))) {
        button.append(node("small", "未挂场景", "unlinked-badge"));
      }
    }
    const place = () => { button.style.left = item.x + "px"; button.style.top = item.y + "px"; };
    place();
    elements.set(item.key, button);
    world.append(button);
    let moved = false;
    pointerDrag(button, event => {
      moved = false;
      const {x, y} = item;
      return {
        move(dx, dy) {
          if (Math.hypot(dx, dy) < 4 && !moved) return;
          moved = true;
          item.x = x + dx / canvasViewport.scale;
          item.y = y + dy / canvasViewport.scale;
          place();
          draw();
        },
        end() {
          if (!moved) return;
          data.canvasPositions[item.key] = {x:item.x, y:item.y};
          persist();
        }
      };
    });
    button.addEventListener("click", event => {
      if (moved && event.detail) { moved = false; event.stopImmediatePropagation(); }
    }, true);
    button.addEventListener("keydown", event => {
      const delta = {ArrowLeft:[-16,0],ArrowRight:[16,0],ArrowUp:[0,-16],ArrowDown:[0,16]}[event.key];
      if (!delta || !event.shiftKey) return;
      event.preventDefault();
      item.x += delta[0];
      item.y += delta[1];
      data.canvasPositions[item.key] = {x:item.x,y:item.y};
      place();
      draw();
      persist();
    });
  }
  controls.append(action("缩小", () => zoom(canvasViewport.scale / 1.2)), scaleLabel,
    action("放大", () => zoom(canvasViewport.scale * 1.2)), action("适应画布", () => {
      const {left, top, right, bottom} = bounds();
      const scale = Math.max(.25, Math.min(1, viewport.clientWidth / (right - left), viewport.clientHeight / (bottom - top)));
      canvasViewport = {x:-left * scale,y:-top * scale,scale};
      draw();
    }), action("整理画布", () => {
      data.canvasPositions = {};
      resetCanvasViewport();
      persist();
      renderCanvas(container);
    }), node("span", "拖空白处平移。拖节点或按 Shift + 方向键移动。红色虚线表示决定为空。", "source-note"));
  pointerDrag(viewport, event => {
    if (event.target.closest("button, .canvas-map")) return null;
    const {x,y} = canvasViewport;
    return {move(dx,dy) {canvasViewport.x = x + dx; canvasViewport.y = y + dy; draw();}};
  });
  viewport.addEventListener("wheel", event => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const box = viewport.getBoundingClientRect();
    zoom(canvasViewport.scale * (event.deltaY < 0 ? 1.13 : 1 / 1.13), event.clientX - box.left, event.clientY - box.top);
  }, {passive:false});
  canvasDetails(detail, byKey.get(canvasSelection), () => renderCanvas(container));
  draw();
  const resize = new ResizeObserver(() => {
    if (!viewport.isConnected) { resize.disconnect(); return; }
    draw();
  });
  resize.observe(viewport);
}

function pointerDrag(element, start) {
  element.addEventListener("pointerdown", event => {
    if (event.button !== 0 || !event.isPrimary) return;
    const operation = start(event);
    if (!operation) return;
    const {clientX, clientY, pointerId} = event;
    element.setPointerCapture(pointerId);
    const move = current => {
      if (current.pointerId === pointerId) operation.move(current.clientX - clientX, current.clientY - clientY);
    };
    const stop = current => {
      if (current.pointerId !== pointerId) return;
      operation.end?.();
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", stop);
      element.removeEventListener("pointercancel", stop);
      element.removeEventListener("lostpointercapture", stop);
    };
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", stop);
    element.addEventListener("pointercancel", stop);
    element.addEventListener("lostpointercapture", stop);
  });
}

function renderCharge(container) {
  container.replaceChildren();
  if (!data.scenes.length) return;
  const figure = node("figure", "", "charge-figure");
  figure.append(node("figcaption", "张力曲线 · + 正向 / − 负向 / ○ 未标。参考 BeatLume 的呈现方式。"));
  const track = node("div", "", "charge-track");
  const chart = node("canvas");
  chart.width = Math.max(290, data.scenes.length * 27);
  chart.height = 84;
  chart.setAttribute("role", "img");
  chart.setAttribute("aria-label", data.scenes.map((scene, i) => `第 ${i + 1} 场 ${scene.charge === "+" ? "正向" : scene.charge === "-" ? "负向" : "未标"}`).join("、"));
  const ctx = chart.getContext("2d");
  ctx.fillStyle = "#637078";
  ctx.font = "11px system-ui";
  ctx.fillText("+", 8, 17);
  ctx.fillText("−", 8, 62);
  ctx.strokeStyle = "#dfd9ca";
  ctx.beginPath();
  ctx.moveTo(21, 36);
  ctx.lineTo(chart.width - 7, 36);
  ctx.stroke();
  const points = data.scenes.map((scene, index) => ({
    x:32 + index * (chart.width - 52) / Math.max(1, data.scenes.length - 1),
    y:scene.charge === "+" ? 13 : scene.charge === "-" ? 59 : 36,
    marked:Boolean(scene.charge)
  }));
  ctx.strokeStyle = "#466f61";
  ctx.lineWidth = 2;
  points.forEach((point, index) => {
    const previous = points[index - 1];
    if (point.marked && previous?.marked) {
      ctx.beginPath();
      ctx.moveTo(previous.x, previous.y);
      ctx.lineTo(point.x, point.y);
      ctx.stroke();
    }
    ctx.fillStyle = point.marked ? "#2f6458" : "#9b9b92";
    ctx.beginPath();
    ctx.arc(point.x, point.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText(String(index + 1), point.x - 3, 79);
  });
  track.append(chart);
  figure.append(track);
  container.append(figure);
}

function renderRevision() {
  const container = $("#revision-list");
  container.replaceChildren(...revisionDefs.map(([key, label]) => {
    const check = node("input");
    check.type = "checkbox";
    check.checked = Boolean(data.revisionChecks[key]);
    check.addEventListener("change", () => {
      if (check.checked) data.revisionChecks[key] = true;
      else delete data.revisionChecks[key];
      persist();
    });
    const item = node("label", "", "check");
    item.append(check, node("span", label));
    return item;
  }));
}

function renderValidation() {
  const container = $("#validation-list");
  container.replaceChildren();
  renderCharge($("#revision-charge"));
  const issue = (title, body) => {
    const section = node("section", "", "validation");
    section.append(node("strong", title), body);
    container.append(section);
  };
  const missing = (field, label) => {
    const entries = data.scenes.filter(scene => !scene[field].trim());
    if (!entries.length) return;
    const list = node("ul");
    entries.forEach(scene => {
      const item = node("li");
      item.append(action(sceneTitle(scene), () => openSource("scene", scene.id)));
      list.append(item);
    });
    issue(`${label} · ${entries.length} 场`, list);
  };
  if (!data.north.storyQuestion.trim()) issue("核心叙事问题为空", action("前往北极星", () => {
    showView("north");
    $('[data-path="storyQuestion"]').focus();
  }));
  missing("decision", "决定未接续");
  const runs = [];
  for (let start = 0; start < data.scenes.length;) {
    const charge = data.scenes[start].charge;
    let end = start + 1;
    while (end < data.scenes.length && data.scenes[end].charge === charge) end++;
    if (charge && end - start >= 3) runs.push(`第 ${start + 1}–${end} 场连续为${charge === "+" ? "正" : "负"}向`);
    start = end;
  }
  if (runs.length) issue("电荷连续同向", node("p", runs.join("、") + "。可以回看这段节奏是否符合预期。"));
  const open = data.threads.filter(isOpenThread);
  if (open.length) {
    const list = node("ul");
    open.forEach(thread => {
      const item = node("li");
      item.append(action(thread.question || "未命名线索", () => openSource("thread", thread.id)));
      list.append(item);
    });
    issue(`未兑现线索 · ${open.length} 条`, list);
  }
  missing("draft", "正文为空");
  missing("change", "本场变化为空");
  const gaps = [
    ...absenceGaps(sceneOccurrences(scene => splitNames(scene.characters).map(name => personName({name})))).map(gap => ["人物", gap]),
    ...absenceGaps(sceneOccurrences(scene => [plotline(scene)])).map(gap => ["情节线", gap])
  ];
  if (gaps.length) {
    const list = node("ul");
    gaps.forEach(([type, gap]) => list.append(node("li", `${type}「${gap.name}」在第 ${gap.from + 1}–${gap.end} 场缺席（${gap.end - gap.from} 场）。`)));
    issue("首次出现后缺席约 5 场或更久", list);
  }
  if (!container.childElementCount) container.append(node("p", "当前未触发结构检查。", "validation ok"));
}

const coachModules = [
  ["north","北极星",[["premise","一句话前提","谁想达成什么，失败会失去什么？"],["highConcept","高概念","这个故事最抓人的设定是什么？"],["storyQuestion","核心叙事问题","你希望读者在读到结尾前一直追问什么？"],["theme","主题","主角的选择会让读者重新思考什么？"],["genre","类型与读者","你想写给哪一类读者？"],["pov","主视角与时态","读者跟谁看这件事，你打算用什么时态？"],["synopsis","一段梗概","哪几件事构成这本书从开头到结尾的一段梗概？"],["expansion","进一步展开","梗概里哪个阶段需要拆出几个具体事件？"]]],
  ["people","人物引擎",[["name","姓名","你怎样称呼这个人物？"],["want","Want","他眼下想得到什么？"],["need","Need","他真正需要学会或接受什么？"],["fear","恐惧与压力","什么损失最让他害怕？"],["relation","与主角的张力","此人逼主角面对什么，或与主角争夺什么？"]]],
  ["structure","结构地图",[]],
  ["scenes","场景",[["title","标题","你怎样一眼认出这场戏？"],["synopsis","梗概","这一场发生了什么？"],["goal","目标","人物在这一场想具体达成什么？"],["conflict","冲突","什么使他得不到想要的东西？"],["change","本场变化","这一场结束时，哪件事和开场不一样？"],["decision","决定","他接下来会主动做哪件事？"]]],
  ["threads","悬念账本",[["question","问题","你希望读者此时追问什么？"],["plan","揭示计划","打算在哪里提出这个问题，又在哪里揭示？"],["check","合理性检查","回看时，读者能找到什么证据？"]]]
];

function renderCoach() {
  const container = $("#coach-body");
  container.replaceChildren();
  if (!coachSession) {
    const module = node("select");
    coachModules.forEach(([key, label]) => module.add(new Option(label, key)));
    const target = node("select");
    const targets = labeled("选择对象", target);
    const methodLookup = {sevenPoints:sevenPointDefs.map(item => item[0]), truby:trubyDefs.map(item => item[0]), circle:circleDefs, beats:beatDefs.map(item => item[1])};
    const methods = {sevenPoints:"七点结构",truby:"Truby 7 步",circle:"故事圈",beats:"15 节拍"};
    const start = action("开始提问", () => {
      const [key, label, fields] = coachModules.find(item => item[0] === module.value);
      const record = key === "north" ? data.north : key === "structure" ? data.structure[target.value] : data[key].find(item => item.id === target.value);
      if (!record) return;
      const questions = key === "structure" ? methodLookup[target.value].map((name,index) => [index,name,`在「${name}」这个位置，会发生什么具体事件或选择？`]) : fields;
      coachSession = {label, record, questions, index:0, drafts:[], follow:false, seed:"", review:false};
      renderCoach();
    }, "primary");
    const updateTargets = () => {
      target.replaceChildren();
      const key = module.value;
      targets.hidden = key === "north";
      if (key === "structure") Object.entries(methods).forEach(([value,label]) => target.add(new Option(label,value)));
      else if (key !== "north") data[key].forEach((record,index) => target.add(new Option(record.name || record.title || record.question || `未命名 ${index + 1}`, record.id)));
      start.disabled = key !== "north" && !target.options.length;
      if (start.disabled) target.add(new Option("请先在对应工作区创建一条记录", ""));
    };
    module.addEventListener("change", updateTargets);
    updateTargets();
    container.append(labeled("选择模块", module), targets, start);
    return;
  }
  const session = coachSession;
  container.append(node("h3", session.label), action("结束并放弃草稿", () => { coachSession = null; renderCoach(); }));
  if (session.review) {
    container.append(node("p", "勾选要写入的字段。需要的话，可以在确认前直接修改草稿。"));
    const selected = session.drafts.map(draft => {
      const check = node("input");
      check.type = "checkbox";
      check.checked = true;
      const choice = node("label", "", "link-check");
      choice.append(check, node("span", draft.label));
      const answer = node("textarea");
      answer.rows = 3;
      answer.value = draft.answer;
      container.append(choice, labeled(draft.label + "草稿", answer));
      return {draft,check,answer};
    });
    if (!selected.length) container.append(node("p", "本轮没有可写入的回答。"));
    if (selected.length) container.append(action("确认写入所选字段", () => {
      const accepted = selected.filter(item => item.check.checked);
      accepted.forEach(({draft,answer}) => session.record[draft.key] = answer.value);
      coachSession = null;
      if (accepted.length) {
        persist("已写入所选字段");
        hydrateBase();
        renderAll();
      } else renderCoach();
    }, "primary"));
    return;
  }
  const [key,label,question] = session.questions[session.index];
  const old = session.record[key];
  const answer = node("textarea");
  answer.rows = 4;
  answer.value = session.seed;
  const next = (save, review = false) => {
    if (save && answer.value.trim()) session.drafts.push({key,label,answer:answer.value});
    session.index++;
    session.follow = false;
    session.seed = "";
    session.review = review || session.index >= session.questions.length;
    renderCoach();
  };
  const controls = node("div", "", "view-controls");
  controls.append(action("收下回答，下一题", () => next(true), "primary"), action("跳过", () => next(false)), action("查看本轮草稿", () => next(true, true)));
  if (!session.follow) controls.append(action("给我一个追问", () => {
    session.seed = answer.value;
    session.follow = true;
    renderCoach();
  }));
  const follow = {
    premise:"把冲突具体化：主角必须在什么时候作出什么选择？",
    want:"发生哪件能被旁人看见的事，才算他得到了想要的东西？",
    need:"哪一次选择能显示他开始改变？",
    change:"把开场和结尾各写成一句可以观察到的事实。",
    decision:"这个决定会让人物下一场必须先做什么？",
    plan:"写出一处埋设和一处兑现的位置，以及读者届时会知道什么。"
  };
  const promptText = session.follow ? follow[key] || "把回答里的一个抽象词换成一次看得见的行动、选择或结果。" : question;
  container.append(node("p", `第 ${session.index + 1} / ${session.questions.length} 题 · ${label}`, "source-note"));
  if (old) container.append(node("p", `当前内容 · ${old}`, "coach-existing"));
  container.append(labeled(promptText, answer), controls);
}

function bindWorkbenchViews() {
  for (const kind of ["scene","thread"]) {
    document.querySelectorAll(`#${kind}-tabs button`).forEach(button => {
      button.addEventListener("click", () => selectTab(kind, button.dataset.tab));
    });
    selectTab(kind, kind === "scene" ? sceneTab : threadTab, false);
  }
  $("#trait-query").addEventListener("input", renderTraitResults);
  $("#trait-filter").addEventListener("change", renderTraitResults);
  $("#trait-person").addEventListener("change", renderTraitResults);
}
