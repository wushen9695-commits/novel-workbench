const STORE_KEY = "novel-workbench-projects-v2";
const LEGACY_KEY = "novel-workbench-v1";
const beatDefs = [
  ["第一幕","开场画面","1%"],["第一幕","主题陈述","5%"],["第一幕","铺垫","1–10%"],
  ["第一幕","催化剂","10%"],["第一幕","争论","10–20%"],["第二幕","进入第二幕","20%"],
  ["第二幕","B 故事","22%"],["第二幕","趣味与游戏","20–50%"],["第二幕","中点","50%"],
  ["第二幕","坏人逼近","50–75%"],["第二幕","一无所有","75%"],["第二幕","灵魂黑夜","75–80%"],
  ["第三幕","进入第三幕","80%"],["第三幕","结局","80–99%"],["第三幕","终场画面","100%"]
];
const circleDefs = ["舒适区","渴望","进入陌生情境","适应 / 寻找","得到想要的","付出沉重代价","返回","改变"];
const sevenPointDefs = [["钩子","主角开始时的处境"],["第一情节点","事件使主角进入新的局面"],["第一夹点","压力迫使主角行动"],["中点","主角的应对发生变化"],["第二夹点","压力升级，旧办法失效"],["第二情节点","获得进入终局所需的条件"],["结局","行动后的最终状态"]];
const trubyDefs = [["弱点与需求","弱点如何妨碍主角？"],["欲望","哪一个具体目标推动主角行动？"],["对手","谁与主角争夺同一个目标？"],["计划","主角准备如何达成目标？"],["与对手的战斗","双方怎样争夺？"],["自我揭示","主角对自己有了什么认识？"],["新的平衡","选择之后形成了怎样的新常态？"]];
const revisionDefs = [
  ["premise","前提句能一句话说清。"],["wantNeed","Want 与 Need 互相拉扯。"],
  ["sceneChange","每个场景结束时局面都有变化。"],["threadPayoff","每条保留的线索都有兑现计划。"],
  ["climaxChoice","高潮是主角主动做出的选择。"],["endingEcho","结尾呼应开场或主题。"]
];
const $ = (selector) => document.querySelector(selector);
const id = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;

const northKeys = ["premise","highConcept","storyQuestion","theme","genre","pov","synopsis","expansion"];
const personKeys = ["name","want","need","fear","relation","fatalFlaw"];
const sceneKeys = ["title","synopsis","beat","circle","charge","mode","goal","conflict","disaster","change","plotline","storyOrder","reaction","dilemma","decision","hook","characters","setting","draft","storyGridInciting","storyGridComplications","storyGridCrisis","storyGridClimax","storyGridResolution","storyGridValueShift"];
const threadKeys = ["question","type","status","plan","check"];
const text = value => typeof value === "string" ? value : typeof value === "number" ? String(value) : "";
const object = value => value && typeof value === "object" && !Array.isArray(value);
const fields = (value, keys) => Object.fromEntries(keys.map(key => [key, text(value[key])]));
const array = value => Array.isArray(value) ? value : [];
const strings = value => [...new Set(array(value).filter(item => typeof item === "string" && item.trim()))];
const withId = item => ({...item, id:text(item.id).trim() || id()});
const oldCircle = ["舒适区","渴望","渴望","进入陌生情境","适应 / 寻找","得到想要的","付出沉重代价","改变"];
const oldBeat = ["开场画面","主题陈述","铺垫","催化剂","进入第二幕","趣味与游戏","B 故事","趣味与游戏","中点","坏人逼近","一无所有","一无所有","进入第三幕","结局","终场画面"];
const oldChecks = {premise:0, wantNeed:2, sceneChange:3, threadPayoff:11, climaxChoice:null, endingEcho:null};

function normalizePerson(value) {
  const item = withId({...value, ...fields(value, personKeys)});
  item.positiveTraits = strings(value.positiveTraits);
  item.negativeTraits = strings(value.negativeTraits);
  if (!item.negativeTraits.includes(item.fatalFlaw)) item.fatalFlaw = "";
  return item;
}

function normalizeScene(value, legacy = false) {
  const item = withId({...value, ...fields(value, sceneKeys)});
  if (!["+", "-", ""].includes(item.charge)) item.charge = "";
  if (legacy) {
    if (/^\d+$/.test(item.beat)) item.beat = oldBeat[Number(item.beat)] ?? item.beat;
    if (/^\d+$/.test(item.circle)) item.circle = oldCircle[Number(item.circle)] ?? item.circle;
  }
  if (Object.hasOwn(value, "valueShift") && !Object.hasOwn(value, "storyGridValueShift")) {
    item.storyGridValueShift = text(value.valueShift);
    delete item.valueShift;
  }
  return item;
}

function normalizeThread(value) {
  return withId({...value, ...fields(value, threadKeys), linkedSceneIds:strings(value.linkedSceneIds)});
}

function fit(values, length) {
  return Array.from({length}, (_, index) => text(values?.[index]));
}

function records(values, normalize) {
  const used = new Set();
  return array(values).filter(object).map(value => {
    const result = normalize(value);
    if (used.has(result.id)) result.id = id();
    used.add(result.id);
    return result;
  });
}

function normalizeProject(value = {}, metadata = {}) {
  const {north, structure, beatNotes, circleNotes, outlineMethods, revision, ...rest} = value;
  const legacy = !object(structure);
  const now = new Date().toISOString();
  const positions = object(value.canvasPositions) ? value.canvasPositions : {};
  const project = {
    ...rest,
    id:metadata.id || text(value.id) || id(),
    title:text(value.title ?? metadata.title ?? "未命名小说"),
    kind:metadata.kind || text(value.kind) || "project",
    createdAt:text(value.createdAt) || now,
    updatedAt:metadata.updatedAt || text(value.updatedAt) || now,
    north:{...(object(north) ? north : {}), ...fields(object(north) ? north : value, northKeys)},
    structure:{
      ...(object(structure) ? structure : {}),
      sevenPoints:fit(structure?.sevenPoints ?? outlineMethods?.sevenPoint, 7),
      truby:fit(structure?.truby ?? outlineMethods?.truby, 7),
      circle:fit(structure?.circle ?? circleNotes, 8),
      beats:fit(structure?.beats ?? beatNotes, 15)
    },
    people:records(value.people, normalizePerson),
    scenes:records(value.scenes, scene => normalizeScene(scene, legacy)),
    threads:records(value.threads, normalizeThread),
    revisionChecks:object(value.revisionChecks) ? {...value.revisionChecks} :
      Object.fromEntries(Object.entries(oldChecks).filter(([, index]) => index !== null && revision?.[index]).map(([key]) => [key, true])),
    canvasPositions:Object.fromEntries(Object.entries(positions).filter(([, point]) => Number.isFinite(point?.x) && Number.isFinite(point?.y))),
    snapshots:array(value.snapshots).filter(item => object(item) && object(item.data)),
    lastAutoSnapshotAt:Number(value.lastAutoSnapshotAt) || 0
  };
  if (legacy && (Array.isArray(beatNotes) || Array.isArray(circleNotes) || Array.isArray(revision))) {
    project.legacyStructure = {beatNotes, circleNotes, revision};
    // 旧版节拍和故事圈划分不同，迁移时按含义分配，原始顺序也随备份保留。
    project.structure.beats = migrateNotes(beatNotes, oldBeat, beatDefs.map(([, name]) => name));
    project.structure.circle = migrateNotes(circleNotes, oldCircle, circleDefs);
  }
  if (legacy && !north) northKeys.forEach(key => delete project[key]);
  return project;
}

function migrateNotes(notes, oldNames, newNames) {
  return newNames.map(name => oldNames.flatMap((old, index) => old === name && text(notes?.[index]) ? [text(notes[index])] : []).join("\n\n"));
}

function blankProject(title) {
  return normalizeProject({title, north:{}, structure:{}});
}

function payload(project) {
  const {id:projectId, kind, snapshots, lastAutoSnapshotAt, createdAt, updatedAt, ...document} = project;
  return structuredClone(document);
}

function loadStore() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORE_KEY));
    if (array(stored?.projects).length) {
      const projects = stored.projects.map(value => normalizeProject(value));
      // Keep the user's active project when adding the bundled examples to an existing store.
      if (stored.exampleVersion !== 9) {
        projects.push(...workbenchExamples.projects.filter(example => !projects.some(project => project.id === example.id)).map(example => normalizeProject(example.data, example)));
      }
      return {activeId:projects.some(project => project.id === stored.activeId) ? stored.activeId : projects[0].id, projects, exampleVersion:9};
    }
    const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY));
    if (object(legacy)) {
      const project = normalizeProject(legacy);
      return {activeId:project.id, projects:[project, ...workbenchExamples.projects.map(example => normalizeProject(example.data, example))], exampleVersion:9};
    }
  } catch (error) {
    console.error("读取工作台数据失败", error);
    document.querySelector("#save-state").textContent = "原有数据读取失败";
    storageReadFailed = true;
  }
  const projects = workbenchExamples.projects.map(example => normalizeProject(example.data, example));
  return {activeId:projects[0].id, projects, exampleVersion:9};
}

let storageReadFailed = false;

function persist(message = "已保存到此浏览器", {recordEdit = true} = {}) {
  clearTimeout(timer);
  if (recordEdit) {
    const now = Date.now();
    data.updatedAt = new Date(now).toISOString();
    if (now - data.lastAutoSnapshotAt > 30 * 60 * 1000) {
      data.snapshots.unshift({id:id(), createdAt:data.updatedAt, label:"自动快照", data:payload(data)});
      data.snapshots = data.snapshots.slice(0, 20);
      data.lastAutoSnapshotAt = now;
    }
  }
  dirty = true;
  $("#save-state").textContent = "正在保存…";
  timer = setTimeout(() => flushSave(message), 180);
}

function flushSave(message = "已保存到此浏览器") {
  if (!dirty) return;
  clearTimeout(timer);
  try {
    if (storageReadFailed) throw new Error("无法安全覆盖现有存储");
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
    dirty = false;
    $("#save-state").textContent = message;
  } catch (error) {
    $("#save-state").textContent = "本地保存失败 · 请导出 JSON";
    console.error(error);
  }
}

function hydrateBase() {
  $("#title").value = data.title;
  document.querySelectorAll("[data-path]").forEach(input => input.value = data.north[input.dataset.path] || "");
  const example = workbenchExamples.projects.find(item => item.id === data.id || item.id === data.sourceExampleId);
  $("#demo-notice").hidden = data.kind !== "demo";
  $("#demo-difference").textContent = {
    "活着":" 交接写福贵的致命缺陷为「沉溺」、早期 Want 为「享乐翻本」，导出写「沉溺成瘾」和「享乐快活」。交接称北极星八项已填，导出的进一步展开为空。",
    "长安十二时辰":" 交接称北极星八项已填，导出的进一步展开为空。",
    "美国众神":" 交接称北极星八项已填，导出的进一步展开为空。导出还缺少画布坐标对象和三条线索的关联列表，界面以空值加载。"
  }[example?.title] || "";
  renderProjectPicker();
}

function bindBase() {
  $("#title").addEventListener("input", event => {
    data.title = event.target.value;
    renderProjectPicker();
    persist();
  });
  document.querySelectorAll("[data-path]").forEach(input => input.addEventListener("input", () => {
    data.north[input.dataset.path] = input.value;
    persist();
  }));
}

function exportProject() {
  const document = payload(data);
  const envelope = {id:data.id, title:data.title, kind:data.kind, updatedAt:data.updatedAt, data:document};
  download(`${data.title || "novel"}.json`, JSON.stringify(envelope, null, 2), "application/json");
}

async function importProject(file) {
  try {
    const parsed = JSON.parse((await file.text()).replace(/^\uFEFF/, ""));
    const entries = Array.isArray(parsed?.projects) ? parsed.projects : [parsed?.project ?? parsed];
    if (!entries.length) throw new Error("空项目列表");
    const projects = entries.map(entry => {
      const body = entry?.data ?? entry;
      const recognized = ["north","structure","premise","outlineMethods","people","scenes","threads"].some(key => Object.hasOwn(body ?? {}, key));
      if (!object(body) || !recognized) throw new Error("无效项目文档");
      const project = normalizeProject(body, {kind:entry.kind, title:entry.title, updatedAt:entry.updatedAt, id:id()});
      if (workbenchExamples.projects.some(example => example.id === entry.id)) project.sourceExampleId = entry.id;
      return project;
    });
    flushSave();
    store.projects.push(...projects);
    store.activeId = projects[0].id;
    data = activeProject();
    hydrateBase();
    renderAll();
    persist(`已导入 ${projects.length} 个项目`, {recordEdit:false});
  } catch (error) {
    console.error(error);
    alert("无法读取项目文件。请选择工作台项目 JSON 或 Muse 项目合集。");
  } finally {
    $("#import-json").value = "";
  }
}

function restoreSnapshot() {
  if (!data.snapshots.length) {
    alert("当前项目没有可恢复的快照。");
    return;
  }
  const dialog = node("dialog", "", "snapshot-dialog");
  const select = node("select");
  data.snapshots.forEach(item => select.add(new Option(`${item.label} · ${new Date(item.createdAt).toLocaleString()}`, item.id)));
  dialog.append(node("h3", "恢复快照"), labeled("选择版本", select), node("p", "恢复前会先保存当前版本。"));
  const actions = node("div", "", "view-controls");
  actions.append(action("取消", () => dialog.close()), action("恢复所选版本", () => {
    const chosen = data.snapshots.find(item => item.id === select.value);
    const previous = {id:id(), createdAt:new Date().toISOString(), label:"恢复前快照", data:payload(data)};
    const position = store.projects.findIndex(project => project.id === data.id);
    const restored = normalizeProject({...chosen.data, snapshots:[previous, ...data.snapshots].slice(0, 20), lastAutoSnapshotAt:Date.now(), createdAt:data.createdAt, sourceExampleId:data.sourceExampleId}, data);
    store.projects[position] = restored;
    data = restored;
    dialog.close();
    hydrateBase();
    renderAll();
    persist("已恢复快照");
  }, "primary"));
  dialog.append(actions);
  dialog.addEventListener("close", () => dialog.remove(), {once:true});
  document.body.append(dialog);
  dialog.showModal();
}

function markdown() {
  const lines = [`# ${data.title || "未命名小说"}`, ""];
  if (data.north.synopsis) lines.push(...data.north.synopsis.split("\n").map(line => `% ${line}`), "");
  for (const scene of data.scenes) {
    lines.push(`## ${scene.title || "未命名场景"}`, "");
    if (scene.synopsis) lines.push(...scene.synopsis.split("\n").map(line => `% ${line}`));
    const names = splitNames(scene.characters);
    if (names.length) lines.push(names.map(name => `@${name}`).join(" "));
    if (scene.draft) lines.push("", scene.draft);
    lines.push("");
  }
  return lines.join("\n");
}

let store = loadStore();
let data = activeProject();
let timer;
let dirty = false;
function activeProject() { return store.projects.find(project => project.id === store.activeId) || store.projects[0]; }

function renderProjectPicker() { const picker = $("#project-picker"); picker.replaceChildren(...store.projects.map(project => new Option(project.title || "未命名小说", project.id, false, project.id === store.activeId))); }
function renderMethodNotes(container, definitions, notes, method) { container.replaceChildren(); definitions.forEach(([name,hint],index) => { const card = document.createElement("article"); card.className = "method-card"; card.innerHTML = `<p>${index + 1}. ${hint}</p><h3>${name}</h3><label>故事事实 / 暂定假设<textarea rows="3" maxlength="450" placeholder="可以留空；填写具体事件、选择或关系变化。"></textarea></label>`; const input = card.querySelector("textarea"); input.value = notes[index]; input.addEventListener("input", () => { data.structure[method][index] = input.value; persist(); }); container.append(card); }); }
function renderStructure() { const beats = $("#beats"), circle = $("#circle"); renderMethodNotes($("#seven-points"), sevenPointDefs, data.structure.sevenPoints, "sevenPoints"); renderMethodNotes($("#truby-steps"), trubyDefs, data.structure.truby, "truby"); beats.replaceChildren(); circle.replaceChildren(); beatDefs.forEach(([act,name,approx],index) => { const card = document.createElement("article"); card.className = "beat-card"; card.innerHTML = `<p>${act} · 约 ${approx}</p><h3>${name}</h3><label>事件 / 选择<textarea rows="4" maxlength="550" placeholder="发生什么，为什么是现在？"></textarea></label>`; const input = card.querySelector("textarea"); input.value = data.structure.beats[index]; input.addEventListener("input", () => { data.structure.beats[index] = input.value; persist(); }); beats.append(card); }); circleDefs.forEach((name,index) => { const card = document.createElement("article"); card.className = "circle-card"; card.innerHTML = `<p>第 ${index + 1} 段</p><h3>${name}</h3><label>主角状态<textarea rows="3" maxlength="450" placeholder="欲望、选择、损失或认识"></textarea></label>`; const input = card.querySelector("textarea"); input.value = data.structure.circle[index]; input.addEventListener("input", () => { data.structure.circle[index] = input.value; persist(); }); circle.append(card); }); }
function bindFields(card, item, callback) { card.querySelectorAll("[data-field]").forEach(input => { input.value = item[input.dataset.field] || ""; const update = () => { item[input.dataset.field] = input.value; callback?.(input); persist(); }; input.addEventListener("input", update); input.addEventListener("change", update); }); }
function wireOrder(card, items, index, render, beforeRemove) { card.querySelector(".move-up")?.addEventListener("click", () => { if (!index) return; [items[index - 1], items[index]] = [items[index], items[index - 1]]; render(); persist(); }); card.querySelector(".move-down")?.addEventListener("click", () => { if (index >= items.length - 1) return; [items[index + 1], items[index]] = [items[index], items[index + 1]]; render(); persist(); }); card.querySelector(".remove").addEventListener("click", () => { beforeRemove?.(items[index]); items.splice(index, 1); render(); persist(); }); }
function renderPeople() { const list = $("#people-list"), template = $("#person-template"); list.replaceChildren(); data.people.forEach((person,index) => { const card = template.content.firstElementChild.cloneNode(true); card.querySelector(".ordinal").textContent = `人物 ${index + 1}`; card.id = "person-" + person.id;
    bindFields(card, person);
    card.querySelector('[data-field="name"]').addEventListener("change", renderTraitLibrary);
    renderPersonTraits(card, person); card.querySelector(".remove").addEventListener("click", () => { data.people.splice(index, 1); renderPeople(); renderTraitLibrary(); persist(); }); list.append(card); }); $("#no-people").hidden = data.people.length > 0; }

function printText(value, fallback = "待补充") { const text = String(value || "").trim(); return text || fallback; }
function renderPrintList(container, items, emptyText) { container.replaceChildren(); if (!items.length) { const item = document.createElement("li"); item.className = "print-empty"; item.textContent = emptyText; container.append(item); return; } items.forEach(([label,text]) => { const item = document.createElement("li"); const name = document.createElement("strong"); name.textContent = label; const content = document.createElement("span"); content.textContent = text; item.append(name, content); container.append(item); }); }
function renderPrintFields(container, fields) { container.replaceChildren(); const filled = fields.filter(([,value]) => String(value || "").trim()); if (!filled.length) { const empty = document.createElement("p"); empty.className = "print-empty"; empty.textContent = "尚未填写故事方向"; container.append(empty); return; } filled.forEach(([label,value]) => { const field = document.createElement("section"); field.className = ["梗概","进一步展开"].includes(label) ? "print-field print-field-wide" : "print-field"; const name = document.createElement("h4"); name.textContent = label; const content = document.createElement("p"); content.textContent = value; field.append(name, content); container.append(field); }); }
function renderPrintPeople() { const list = $("#print-people"); list.replaceChildren(); if (!data.people.length) { const empty = document.createElement("p"); empty.className = "print-empty"; empty.textContent = "尚未添加人物"; list.append(empty); return; } data.people.forEach((person,index) => { const card = document.createElement("article"); card.className = "print-person"; const title = document.createElement("h4"); title.textContent = `${index + 1}. ${person.name || "未命名人物"}`; const details = document.createElement("div"); details.className = "print-person-flow"; [["动机与愿望",person.want],["内在需求与缺陷",person.need],["恐惧与压力",person.fear],["与主角的张力",person.relation],["积极特质",person.positiveTraits.join("、")],["消极特质",person.negativeTraits.join("、")],["致命缺陷",person.fatalFlaw]].forEach(([label,value]) => { const field = document.createElement("span"); field.className = "print-person-field"; const name = document.createElement("strong"); name.textContent = `${label}：`; const content = document.createElement("span"); content.textContent = printText(value); field.append(name, content); details.append(field); }); card.append(title, details); list.append(card); }); }
function appendPrintSceneField(container, label, value) { if (!String(value || "").trim()) return; const field = document.createElement("span"); field.className = "print-scene-field"; const name = document.createElement("strong"); name.textContent = `${label}：`; const content = document.createElement("span"); content.textContent = value; field.append(name, content); container.append(field); }
function renderPrintScenes(container, scenes, startIndex, emptyText) { container.replaceChildren(); if (!scenes.length) { const empty = document.createElement("p"); empty.className = "print-empty"; empty.textContent = emptyText; container.append(empty); return; } scenes.forEach((scene,index) => { const card = document.createElement("article"); card.className = "print-scene"; const header = document.createElement("header"); header.className = "print-scene-head"; const title = document.createElement("h4"); title.textContent = `场景 ${startIndex + index + 1}　${scene.title || "未命名场景"}`; const mode = { scene:"Scene / 行动", sequel:"Sequel / 消化", hybrid:"场景 + 续场" }[scene.mode]; const meta = document.createElement("p"); meta.textContent = [mode, scene.characters && `人物：${scene.characters}`, scene.setting && `地点：${scene.setting}`].filter(Boolean).join("　·　") || "待补充场景元信息"; header.append(title, meta); const flow = document.createElement("div"); flow.className = "print-scene-flow"; [["梗概",scene.synopsis],["本场变化",scene.change],["目标",scene.goal],["冲突",scene.conflict],["新局面",scene.disaster],["反应",scene.reaction],["困境",scene.dilemma],["决定",scene.decision]].forEach(([label,value]) => appendPrintSceneField(flow, label, value)); const notes = document.createElement("div"); notes.className = "print-scene-notes"; [["情节线",scene.plotline],["故事时间序号",scene.storyOrder],["尾钩",scene.hook],["价值变化",scene.storyGridValueShift],["Story Grid 触发",scene.storyGridInciting],["Story Grid 递进复杂化",scene.storyGridComplications],["Story Grid 危机",scene.storyGridCrisis],["Story Grid 高潮",scene.storyGridClimax],["Story Grid 结果",scene.storyGridResolution]].forEach(([label,value]) => appendPrintSceneField(notes, label, value)); if (!flow.childElementCount && !notes.childElementCount) { const empty = document.createElement("p"); empty.className = "print-empty"; empty.textContent = "尚未填写场景推进内容"; card.append(header, empty); } else { card.append(header, flow, notes); } container.append(card); }); }
function renderPrintPreview() { const title = data.title || "未命名小说"; const filledNotes = (definitions, notes) => notes.map((note,index) => String(note || "").trim() ? [definitions[index][0], note] : null).filter(Boolean); const splitIndex = Math.ceil(data.scenes.length / 2); $("#print-title").textContent = title; $("#print-structure-title").textContent = title; $("#print-scenes-front-title").textContent = title; $("#print-scenes-back-title").textContent = title; $("#print-meta").textContent = [data.north.genre, data.north.pov].filter(Boolean).join(" / ") || "项目低频参考"; renderPrintFields($("#print-story-core"), [["一句话前提",data.north.premise],["高概念",data.north.highConcept],["叙事问题",data.north.storyQuestion],["主题",data.north.theme],["梗概",data.north.synopsis],["进一步展开",data.north.expansion]]); renderPrintList($("#print-seven-points"), filledNotes(sevenPointDefs, data.structure.sevenPoints), "尚未填写七点结构"); renderPrintList($("#print-truby"), filledNotes(trubyDefs, data.structure.truby), "尚未填写 Truby 7 步"); renderPrintList($("#print-beats"), data.structure.beats.map((note,index) => String(note || "").trim() ? [beatDefs[index][1], note] : null).filter(Boolean), "尚未填写 15 节拍"); renderPrintList($("#print-circle"), data.structure.circle.map((note,index) => String(note || "").trim() ? [circleDefs[index], note] : null).filter(Boolean), "尚未填写主角故事圈"); renderPrintList($("#print-threads"), data.threads.map(thread => { const text = [thread.question, thread.plan, thread.check].filter(Boolean).join("；"); return text ? [`${thread.type || "线索"} / ${thread.status || "未标注"}`, text] : null; }).filter(Boolean), "尚未添加线索资料"); renderPrintPeople(); renderPrintScenes($("#print-scenes-front"), data.scenes.slice(0, splitIndex), 0, "尚未添加场景"); renderPrintScenes($("#print-scenes-back"), data.scenes.slice(splitIndex), splitIndex, data.scenes.length ? "场景已全部放入正面" : "尚未添加场景"); }
function showView(viewId) {
  if (viewId !== currentView && sceneTab === "canvas") resetCanvasViewport();
  currentView = viewId; document.querySelectorAll(".view").forEach(view => { view.hidden = view.id !== viewId; view.classList.toggle("active", view.id === viewId); }); document.querySelectorAll(".nav").forEach(button => button.classList.toggle("active", button.dataset.view === viewId)); if (viewId === "revision") renderValidation(); if (viewId === "print-preview") renderPrintPreview();
  if (viewId === "scenes") renderScenes();
  if (viewId === "tension") renderThreads();
  if (viewId === "coach") renderCoach();
  if (viewId === "people") renderTraitLibrary(); }
function download(filename, content, type) { const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([content], { type })); link.download = filename; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 0); }
function markdownOutline() { const lines = [`# ${data.title || "未命名小说"}`, "", `**前提**：${data.north.premise}`, "", `**高概念**：${data.north.highConcept}`, "", `**叙事问题**：${data.north.storyQuestion}`, "", `**主题**：${data.north.theme}`, "", `**梗概**：${data.north.synopsis}`, "", `**进一步展开**：${data.north.expansion}`, ""]; const addMethod = (title, definitions, notes) => { lines.push(`## ${title}`, ""); definitions.forEach(([name],index) => lines.push(`### ${index + 1}. ${name}`, notes[index] || "", "")); }; addMethod("七点结构", sevenPointDefs, data.structure.sevenPoints); addMethod("Truby 7 步", trubyDefs, data.structure.truby); lines.push("## 15 节拍", ""); beatDefs.forEach(([act,name,approx],index) => lines.push(`### ${index + 1}. ${name}（${act}）`, data.structure.beats[index], "")); lines.push("## 主角故事圈", ""); circleDefs.forEach((name,index) => lines.push(`### ${index + 1}. ${name}`, data.structure.circle[index], "")); lines.push("## 场景与正文", ""); data.scenes.forEach((scene,index) => { const mode = { scene:"Scene / 行动", sequel:"Sequel / 消化", hybrid:"场景 + 续场" }[scene.mode] || "未标注"; lines.push(`### ${index + 1}. ${scene.title || "未命名场景"}`, `- 单位类型：${mode}`, `- 梗概：${scene.synopsis || ""}`, `- 本场变化：${scene.change || ""}`, `- 出场人物：${scene.characters || ""}`, `- 情节线：${scene.plotline || ""}`, `- 故事时间序号：${scene.storyOrder || ""}`, `- 目标：${scene.goal || ""}`, `- 冲突：${scene.conflict || ""}`, `- 灾难 / 新局面：${scene.disaster || ""}`, `- 反应：${scene.reaction || ""}`, `- 困境 / 两难：${scene.dilemma || ""}`, `- 决定 / 下一个目标：${scene.decision || ""}`, `- 价值变化：${scene.storyGridValueShift || ""}`); const hasStoryGrid = [scene.storyGridInciting,scene.storyGridComplications,scene.storyGridCrisis,scene.storyGridClimax,scene.storyGridResolution].some(Boolean); if (hasStoryGrid) lines.push(`- Story Grid 触发：${scene.storyGridInciting || ""}`, `- Story Grid 递进复杂化 / 转折：${scene.storyGridComplications || ""}`, `- Story Grid 危机：${scene.storyGridCrisis || ""}`, `- Story Grid 高潮：${scene.storyGridClimax || ""}`, `- Story Grid 结果：${scene.storyGridResolution || ""}`); lines.push("", scene.draft || "", ""); }); lines.push("## 悬念账本", ""); data.threads.forEach(thread => lines.push(`### ${thread.question || "未命名线索"}`, `- ${thread.type || ""} / ${thread.status || ""}`, thread.plan || "", thread.check || "", "")); return lines.join("\n"); }
function snapshot(label) {
  if (!label) {
    label = prompt("快照名称", "手动快照");
    if (label === null) return;
    label = label.trim() || "手动快照";
  } data.snapshots.unshift({ id:id(), createdAt:new Date().toISOString(), label, data:payload(data) }); data.snapshots = data.snapshots.slice(0, 20); persist("快照已保存到此浏览器"); }

function createProject() { flushSave(); const title = prompt("新项目名称：", "未命名小说"); if (title === null) return; const project = blankProject(title.trim() || "未命名小说"); store.projects.push(project); store.activeId = project.id; data = project; hydrateBase(); renderAll(); persist("新项目已创建"); }
function deleteProject() { flushSave(); const project = activeProject(); if (!confirm(`删除“${project.title || "未命名小说"}”？此操作会删除该项目及其本地快照，且无法恢复。`)) return; const index = store.projects.findIndex(item => item.id === project.id); store.projects.splice(index, 1); if (!store.projects.length) store.projects.push(blankProject()); const nextIndex = Math.min(index, store.projects.length - 1); store.activeId = store.projects[nextIndex].id; data = activeProject(); hydrateBase(); renderAll(); persist("项目已删除"); }

$("#project-picker").addEventListener("change", event => { flushSave(); store.activeId = event.target.value; data = activeProject(); hydrateBase(); renderAll(); persist("已切换项目"); });
document.querySelectorAll(".nav").forEach(button => button.addEventListener("click", () => showView(button.dataset.view)));
$("#new-project").addEventListener("click", createProject);
$("#delete-project").addEventListener("click", deleteProject);
$("#save-snapshot").addEventListener("click", () => snapshot());
$("#restore-snapshot").addEventListener("click", restoreSnapshot);
$("#add-person").addEventListener("click", () => { data.people.push(normalizePerson({})); renderPeople(); renderTraitLibrary(); persist(); });
$("#add-scene").addEventListener("click", () => { const scene = normalizeScene({mode:"hybrid"}); data.scenes.push(scene); openSource("scene", scene.id); persist(); });
$("#add-thread").addEventListener("click", () => { const thread = normalizeThread({type:"叙事问题",status:"已埋设"}); data.threads.push(thread); openSource("thread", thread.id); persist(); });
$("#export-json").addEventListener("click", exportProject);
$("#export-outline-md").addEventListener("click", () => download(`${data.title || "novel"}-大纲.md`, markdownOutline(), "text/markdown;charset=utf-8"));
$("#export-md").addEventListener("click", () => download(`${data.title || "novel"}.md`, markdown(), "text/markdown;charset=utf-8"));
$("#print-page").addEventListener("click", () => window.print());
$("#import-json").addEventListener("change", event => { if (event.target.files[0]) importProject(event.target.files[0]); });
bindWorkbenchViews();
bindBase();
hydrateBase();
renderAll();
window.addEventListener("pagehide", () => flushSave());
document.addEventListener("visibilitychange", () => { if (document.hidden) flushSave(); });
