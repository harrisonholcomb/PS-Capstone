const STORAGE_KEY = "shared-space-requests-v1";
const SPACE_LAYOUT_STORAGE_KEY = "shared-space-layout-v1";
const SLOTS_PER_FLOOR = 9;
const FLOOR_GRID_SIZE = 6;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;
const ASSET_BASE = document.documentElement.hasAttribute("data-concept") ? "../" : "";
const PEOPLE = { jordan:{name:"Jordan",initial:"J"}, maya:{name:"Maya",initial:"M"}, alex:{name:"Alex",initial:"A"} };
const URGENCY = { whenever:{label:"Whenever",rank:1}, soon:{label:"Soon",rank:2}, urgent:{label:"Urgent",rank:3} };
const DEFAULT_ROOMS = [
  {id:"bedroom-1",name:"Bedroom 1",x:2,y:2,w:25,h:28,messiness:10,sensorOnline:false,sensorNote:"No live sensor installed",owners:["jordan"]},
  {id:"bedroom-2",name:"Bedroom 2",x:2,y:33,w:25,h:28,messiness:45,sensorOnline:false,sensorNote:"No live sensor installed",owners:["maya"]},
  {id:"bedroom-3",name:"Bedroom 3",x:75,y:2,w:23,h:28,messiness:20,sensorOnline:false,sensorNote:"No live sensor installed",owners:["alex"]},
  {id:"bath-1",name:"Bath 1",x:29,y:2,w:15,h:28,messiness:20,sensorOnline:true,sensorNote:"Monitoring sink and counter live",owners:["jordan","maya"]},
  {id:"bath-2",name:"Bath 2",x:75,y:33,w:23,h:28,messiness:25,sensorOnline:true,sensorNote:"Monitoring sink and counter live",owners:["maya","alex"]},
  {id:"living-room",name:"Living room",x:46,y:2,w:27,h:59,messiness:50,sensorOnline:true,sensorNote:"Monitoring the dining table live",owners:["jordan","maya","alex"]},
  {id:"kitchen",name:"Kitchen",x:2,y:64,w:96,h:34,messiness:20,sensorOnline:true,sensorNote:"Monitoring sink and counter live",owners:["jordan","maya","alex"]}
];
const seededRequest = { id:"seed-countertops", source:"manual", text:"Keep the countertops clean after cooking.", urgency:"soon", createdBy:"maya", createdAnonymously:false, createdAt:"2026-10-21T18:00:00.000Z", status:"open", completedBy:null, completedAnonymously:false, completedAt:null };
const bathroomRecognition = { id:"bathroom-clean", title:"Alex cleaned the bathroom", body:"A little care that makes the whole apartment nicer.", occurredAt:new Date(Date.now() - 2 * HOUR_MS).toISOString() };
const seededThanksHistory = [
  { id:"history-table", title:"Maya cleared the dining table", body:"The shared table was ready for everyone again.", occurredAt:new Date(Date.now() - 2 * DAY_MS).toISOString() },
  { id:"history-recycling", title:"Alex handled the recycling", body:"One less shared task for the household to worry about.", occurredAt:new Date(Date.now() - 4 * DAY_MS).toISOString() },
  { id:"history-counter", title:"Jordan wiped down the counters", body:"A small reset that made the kitchen easier to use.", occurredAt:new Date(Date.now() - 6 * DAY_MS).toISOString() }
];

const els = {
  scene:document.querySelector("#kitchenScene"), photo:document.querySelector("#kitchenPhoto"), action:document.querySelector("#primaryAction"), narration:document.querySelector("#sceneNarration"), surfaceStatus:document.querySelector("#surfaceStatus"), readingCaption:document.querySelector("#readingCaption"), empty:document.querySelector("#emptyState"), alert:document.querySelector("#alertCard"), clean:document.querySelector("#cleanCard"), recognition:document.querySelector("#recognitionCard"), bathroom:document.querySelector("#bathroomCard"), recognitionFeed:document.querySelector("#recognitionFeed"), thanksHistory:document.querySelector("#thanksHistory"), feed:document.querySelector("#activityFeed"), feedLabel:document.querySelector(".activity-label"), roomOverview:document.querySelector("#roomOverview"), boardRooms:document.querySelector("#boardRooms"), title:document.querySelector("#board-title"), renameSpaceButton:document.querySelector("#renameSpaceButton"), spaces:document.querySelector("#spacesView"), spacesMapStage:document.querySelector("#spacesMapStage"), unitPlan:document.querySelector("#unitPlan"), addRoomButton:document.querySelector("#addRoomButton"), roomDetail:document.querySelector("#roomDetail"), roomDetailBack:document.querySelector("#roomDetailBack"), roomDetailTitle:document.querySelector("#roomDetailTitle"), renameRoomButton:document.querySelector("#renameRoomButton"), roomDetailState:document.querySelector("#roomDetailState"), roomSensorStatus:document.querySelector("#roomSensorStatus"), roomOwnerOptions:document.querySelector("#roomOwnerOptions"), ownerEmptyNote:document.querySelector("#ownerEmptyNote"), thanks:document.querySelector("#thanksView"), requestButton:document.querySelector("#openRequestDialog"), requestsPanel:document.querySelector("#requestsPanel"), requestList:document.querySelector("#requestList"), requestCount:document.querySelector("#requestCount"), requestDialog:document.querySelector("#requestDialog"), requestForm:document.querySelector("#requestForm"), requestText:document.querySelector("#requestText"), charCount:document.querySelector("#requestCharCount"), requestError:document.querySelector("#requestError"), completionDialog:document.querySelector("#completionDialog"), completionForm:document.querySelector("#completionForm"), completionTask:document.querySelector("#completionTask"), spaceNameDialog:document.querySelector("#spaceNameDialog"), spaceNameForm:document.querySelector("#spaceNameForm"), spaceNameInput:document.querySelector("#spaceNameInput"), roomNameDialog:document.querySelector("#roomNameDialog"), roomNameForm:document.querySelector("#roomNameForm"), roomNameInput:document.querySelector("#roomNameInput"), roomNameHeading:document.querySelector("#roomNameHeading"), roomNameSubmit:document.querySelector("#roomNameSubmit")
};

const savedSpace = loadSpaceLayout();
const state = {
  step:0, activeView:"board", activeRoomId:null, roomNameMode:"add",
  roomMessiness:20, ...savedSpace, requests:loadRequests(),
  completionRequestId:null, sensorRecognitionAt:null
};
const floorUI = Object.fromEntries([
  "floorSelect", "floorFeedback", "addFloorButton", "deleteFloorButton", "addFloorDialog",
  "addFloorForm", "floorNameInput", "deleteFloorDialog", "deleteFloorForm", "deleteFloorSummary"
].map(id => [id, document.getElementById(id)]));

function isIdentity(value){ return value === null || Object.prototype.hasOwnProperty.call(PEOPLE,value); }
function isValidRoom(room){
  return room && typeof room.id==="string" && typeof room.name==="string" && room.name.trim() && room.name.length<=24 &&
    Number.isFinite(room.messiness) &&
    typeof room.sensorOnline==="boolean" && typeof room.sensorNote==="string" && Array.isArray(room.owners) && room.owners.every(owner=>Object.prototype.hasOwnProperty.call(PEOPLE,owner));
}
function migrateRooms(rooms) {
  const floors = [{id:"main", name:"Main floor", slots:Array(SLOTS_PER_FLOOR).fill(null)}];
  for (const {x, y, w, h, ...room} of rooms) {
    let floor = floors.at(-1);
    if (floor.slots.every(Boolean)) {
      floor = {id:`imported-${floors.length}`, name:`Floor ${floors.length + 1}`, slots:Array(SLOTS_PER_FLOOR).fill(null)};
      floors.push(floor);
    }
    const col = Math.min(2, Math.max(0, Math.floor((x + w / 2) * 0.03))) || 0;
    const row = Math.min(2, Math.max(0, Math.floor((y + h / 2) * 0.03))) || 0;
    const distance = index => Math.abs(index % 3 - col) + Math.abs(Math.floor(index / 3) - row);
    const openSlots = floor.slots.map((value, index) => value ? -1 : index).filter(index => index >= 0);
    openSlots.sort((a, b) => distance(a) - distance(b));
    floor.slots[openSlots[0]] = {...room, owners:[...room.owners]};
  }
  return floors;
}
function loadSpaceLayout() {
  const fallback = {spaceName:"Unit 402", floors:migrateRooms(DEFAULT_ROOMS), activeFloorId:"main"};
  try {
    const payload = JSON.parse(localStorage.getItem(SPACE_LAYOUT_STORAGE_KEY));
    if (typeof payload?.spaceName !== "string" || !payload.spaceName.trim() || payload.spaceName.length > 40) return fallback;
    if (payload.version === 1 && Array.isArray(payload.rooms) && payload.rooms.every(isValidRoom)) {
      return {...fallback, spaceName:payload.spaceName, floors:migrateRooms(payload.rooms)};
    }
    if (payload.version !== 2 || !Array.isArray(payload.floors) || !payload.floors.length) return fallback;
    const valid = payload.floors.every(floor => typeof floor?.id === "string" && typeof floor.name === "string" &&
      Array.isArray(floor.slots) && floor.slots.length <= FLOOR_GRID_SIZE ** 2 && floor.slots.every(room => room === null || isValidRoom(room)));
    if (!valid) return fallback;
    const activeFloorId = payload.floors.find(floor => floor.id === payload.activeFloorId)?.id ?? payload.floors[0].id;
    return {spaceName:payload.spaceName, floors:payload.floors, activeFloorId};
  } catch {
    return fallback;
  }
}
function saveSpaceLayout() {
  try {
    const {spaceName, floors, activeFloorId} = state;
    localStorage.setItem(SPACE_LAYOUT_STORAGE_KEY, JSON.stringify({version:2, spaceName, floors, activeFloorId}));
  } catch {}
}
function isValidRequest(item){
  if(!item || item.source!=="manual" || typeof item.id!=="string") return false;
  if(typeof item.text!=="string" || !item.text.trim() || item.text.length>160) return false;
  if(!Object.prototype.hasOwnProperty.call(URGENCY,item.urgency)) return false;
  if(!isIdentity(item.createdBy) || typeof item.createdAnonymously!=="boolean") return false;
  if((item.createdAnonymously && item.createdBy!==null) || (!item.createdAnonymously && item.createdBy===null)) return false;
  if(!Number.isFinite(Date.parse(item.createdAt)) || !["open","completed"].includes(item.status)) return false;
  if(item.status==="completed"){
    if(!isIdentity(item.completedBy) || typeof item.completedAnonymously!=="boolean") return false;
    if((item.completedAnonymously && item.completedBy!==null) || (!item.completedAnonymously && item.completedBy===null)) return false;
    if(!Number.isFinite(Date.parse(item.completedAt))) return false;
  }
  return true;
}
function loadRequests(){
  try{
    const raw=localStorage.getItem(STORAGE_KEY); if(!raw) return [{...seededRequest}];
    const payload=JSON.parse(raw); if(payload?.version!==1 || !Array.isArray(payload.requests)) throw new Error();
    if(!payload.requests.every(isValidRequest)) throw new Error(); return payload.requests;
  }catch(_error){ return [{...seededRequest}]; }
}
function saveRequests(){ try{ localStorage.setItem(STORAGE_KEY,JSON.stringify({version:1,requests:state.requests})); }catch(_error){} }
function makeId(){ return globalThis.crypto?.randomUUID?.() || `request-${Date.now()}-${Math.random().toString(16).slice(2)}`; }
function personName(id,anonymous,fallback="A roommate"){ return anonymous || !id ? fallback : PEOPLE[id].name; }
function postedTime(value){ const date=new Date(value); return Number.isFinite(date.getTime()) ? date.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}) : "Recently"; }
function ageMs(value){ const time=Date.parse(value); return Number.isFinite(time) ? Math.max(0,Date.now()-time) : Infinity; }
function timeAgo(value){ const age=ageMs(value); if(age<60*1000)return "Just now"; if(age<HOUR_MS)return `${Math.floor(age/(60*1000))}m ago`; if(age<DAY_MS)return `${Math.floor(age/HOUR_MS)}h ago`; return `${Math.floor(age/DAY_MS)}d ago`; }

function createRequestCard(request){
  const article=document.createElement("article"); article.className=`manual-request urgency-${request.urgency}`; article.dataset.requestId=request.id;
  const icon=document.createElement("div"); icon.className="request-avatar"; icon.textContent=request.createdAnonymously?"•":PEOPLE[request.createdBy].initial;
  const content=document.createElement("div"), kicker=document.createElement("small"), title=document.createElement("b"), meta=document.createElement("div"), urgency=document.createElement("span"), time=document.createElement("span"), done=document.createElement("button");
  kicker.textContent=personName(request.createdBy,request.createdAnonymously,"Anonymous"); title.textContent=request.text;
  meta.className="request-meta"; urgency.className=`urgency-pill urgency-${request.urgency}`; urgency.textContent=URGENCY[request.urgency].label; time.textContent=`Posted ${postedTime(request.createdAt)}`; meta.append(urgency,time);
  done.className="complete-request"; done.type="button"; done.dataset.completeRequest=request.id; done.textContent="Mark done";
  content.append(title,kicker,meta,done); article.append(icon,content); return article;
}
function createCompletedActivity(request){
  const article=document.createElement("article"); article.className="feed-card recognition-card manual-recognition-card"; article.dataset.messageId=`completed-${request.id}`; article.dataset.occurredAt=request.completedAt; article.dataset.generatedCompletion="true";
  const icon=document.createElement("div"); icon.className="feed-icon"; icon.textContent="♥";
  const content=document.createElement("div"), age=document.createElement("span"), title=document.createElement("b"), reactions=document.createElement("div");
  title.textContent=`${personName(request.completedBy,request.completedAnonymously)} handled: ${request.text}`;
  age.className="activity-age"; age.dataset.activityAge=""; age.textContent=timeAgo(request.completedAt);
  reactions.className="reaction-row"; reactions.setAttribute("aria-label","React to this completed request"); reactions.innerHTML='<button type="button" data-reaction="heart" aria-pressed="false">♥ <span>0</span></button><button type="button" data-reaction="spark" aria-pressed="false">✨ <span>0</span></button><button type="button" data-reaction="thanks" aria-pressed="false">Say thanks</button>';
  content.append(title,age,reactions); article.append(icon,content); return article;
}
function createThanksHistoryCard(item){
  const article=document.createElement("article"); article.className="feed-card recognition-card past-thanks-card"; article.dataset.messageId=item.id; article.dataset.occurredAt=item.occurredAt;
  article.innerHTML=`<div class="feed-icon" aria-hidden="true">✦</div><div><b></b><span class="activity-age" data-activity-age>${timeAgo(item.occurredAt)}</span><div class="reaction-row" aria-label="React to this household thanks"><button type="button" data-reaction="history-heart" aria-pressed="false">♥ <span>0</span></button><button type="button" data-reaction="history-spark" aria-pressed="false">✨ <span>0</span></button><button type="button" data-reaction="history-thanks" aria-pressed="false">Say thanks</button></div></div>`;
  article.querySelector("b").textContent=item.title; return article;
}
function recognitionEventsForArchive(){
  const completed=state.requests.filter(r=>r.status==="completed"&&ageMs(r.completedAt)>=DAY_MS&&ageMs(r.completedAt)<=WEEK_MS).map(r=>({id:`completed-${r.id}`,title:`${personName(r.completedBy,r.completedAnonymously)} handled: ${r.text}`,body:"Thanks for helping the shared space run a little more smoothly.",occurredAt:r.completedAt}));
  const archivedBathroom = ageMs(bathroomRecognition.occurredAt) >= DAY_MS ? [bathroomRecognition] : [];
  return [...completed,...archivedBathroom,...seededThanksHistory].filter(item=>ageMs(item.occurredAt)<=WEEK_MS).sort((a,b)=>Date.parse(b.occurredAt)-Date.parse(a.occurredAt));
}
const demoThanks = document.querySelector("#demoThanks");
const demoThanksCards = document.querySelector("#demoThanksCards");
const initialCleanupReactions = els.recognition.querySelector(".reaction-row").cloneNode(true);
let cleaningTimer = null;

function addDemoThanks(card) {
  demoThanks.hidden = false;
  demoThanksCards.prepend(card);
}

function clearDemoThanks() {
  clearTimeout(cleaningTimer);
  cleaningTimer = null;
  demoThanksCards.replaceChildren();
  demoThanks.hidden = true;
  state.sensorRecognitionAt = null;
  delete els.recognition.dataset.reacted;
  els.recognition.querySelector(".reaction-row").replaceWith(initialCleanupReactions.cloneNode(true));
}

function recordCleanupThanks() {
  state.sensorRecognitionAt = new Date().toISOString();
  renderRecognitionLifecycle();
  const card = els.recognition.cloneNode(true);
  card.removeAttribute("id");
  card.querySelectorAll("[id]").forEach(element => element.removeAttribute("id"));
  addDemoThanks(card);
}
function updateActivityAges(){ document.querySelectorAll("[data-activity-age]").forEach(label=>{const card=label.closest("[data-occurred-at]");if(card)label.textContent=timeAgo(card.dataset.occurredAt);}); }
function renderRecognitionLifecycle(){
  els.recognitionFeed.querySelectorAll("[data-generated-completion]").forEach(card=>card.remove());
  state.requests.filter(r=>r.status==="completed"&&ageMs(r.completedAt)<DAY_MS).forEach(request=>els.recognitionFeed.append(createCompletedActivity(request)));
  els.bathroom.dataset.occurredAt=bathroomRecognition.occurredAt; els.bathroom.hidden=ageMs(bathroomRecognition.occurredAt)>=DAY_MS;
  if(state.sensorRecognitionAt){els.recognition.dataset.occurredAt=state.sensorRecognitionAt;els.recognition.hidden=ageMs(state.sensorRecognitionAt)>=DAY_MS;}else{delete els.recognition.dataset.occurredAt;els.recognition.hidden=true;}
  [...els.recognitionFeed.querySelectorAll(":scope > .feed-card")].sort((a,b)=>Date.parse(b.dataset.occurredAt||0)-Date.parse(a.dataset.occurredAt||0)).forEach(card=>els.recognitionFeed.append(card));
  els.thanksHistory.replaceChildren(...recognitionEventsForArchive().map(createThanksHistoryCard)); updateActivityAges();
}
function renderRequests(){
  const open=state.requests.filter(r=>r.status==="open").sort((a,b)=>URGENCY[b.urgency].rank-URGENCY[a.urgency].rank || Date.parse(b.createdAt)-Date.parse(a.createdAt));
  els.requestCount.textContent=`${open.length} ${open.length===1?"request":"requests"}`; els.requestList.replaceChildren();
  if(!open.length){ const empty=document.createElement("div"); empty.className="request-empty"; empty.innerHTML="<b>No open requests</b>"; els.requestList.append(empty); }
  else open.forEach(request=>els.requestList.append(createRequestCard(request)));
  renderRecognitionLifecycle();
}
function roomMessiness(room){return room.id==="kitchen"?state.roomMessiness:room.messiness;}
function cleanlinessState(value){return value>=80?"state-care":value>=40?"state-watch":"state-clean";}
function cleanlinessLabel(value){return value>=80?"Needs attention":value>=40?"Watch":"Clean";}
function ownershipLabel(owners){return owners.length?owners.map(owner=>PEOPLE[owner].name).join(" + "):"Unassigned";}
function activeFloor(){return state.floors.find(floor => floor.id === state.activeFloorId);}
function roomById(id){return activeFloor().slots.find(room => room?.id === id);}
const roomColorInput = document.querySelector("#roomColor");
const roomColorSetting = document.querySelector("#roomColorSetting");
const roomColorPreview = document.querySelector("#roomColorPreview");
const roomColorSwatches = document.querySelector("#roomColorSwatches");
const roomColorPresets = [
  ["Slate", "#748496"], ["Blue", "#4179c5"], ["Teal", "#14877e"], ["Green", "#55964d"],
  ["Yellow", "#d9a72f"], ["Orange", "#d87940"], ["Rose", "#c95b78"], ["Plum", "#805080"]
];

for (const [name, color] of roomColorPresets) {
  const swatch = document.createElement("button");
  swatch.type = "button";
  swatch.className = "room-color-swatch";
  swatch.dataset.color = color;
  swatch.title = name;
  swatch.setAttribute("aria-label", name);
  swatch.style.setProperty("--swatch-color", color);
  roomColorSwatches.append(swatch);
}

function roomColor(room) {
  return /^#[a-f0-9]{6}$/i.test(room.color) ? room.color.toLowerCase() : "#748496";
}

function renderRoomColor(room) {
  const color = roomColor(room);
  roomColorInput.value = color;
  roomColorPreview.style.setProperty("--swatch-color", color);
  for (const swatch of roomColorSwatches.children) {
    swatch.setAttribute("aria-pressed", String(swatch.dataset.color === color));
  }
}

function roomBounds(room, index) {
  return room.bounds ?? {x:(index % 3) * 2, y:Math.floor(index / 3) * 2, width:2, height:2};
}
function canPlaceRoom(slots, index, box) {
  const {x,y,width,height} = box;
  if (x < 0 || y < 0 || width < 1 || height < 1 || x + width > FLOOR_GRID_SIZE || y + height > FLOOR_GRID_SIZE) return false;
  return slots.every((room, otherIndex) => {
    if (!room || otherIndex === index) return true;
    const other = roomBounds(room, otherIndex);
    return x + width <= other.x || other.x + other.width <= x ||
      y + height <= other.y || other.y + other.height <= y;
  });
}
function firstRoomSpot(slots) {
  for (const size of [2, 1]) {
    for (let y = 0; y <= FLOOR_GRID_SIZE - size; y++) {
      for (let x = 0; x <= FLOOR_GRID_SIZE - size; x++) {
        const box = {x,y,width:size,height:size};
        if (canPlaceRoom(slots, -1, box)) return box;
      }
    }
  }
  return null;
}
function placeRoomBlock(block, {x,y,width,height}) {
  block.style.gridColumn = `${x + 1} / span ${width}`;
  block.style.gridRow = `${y + 1} / span ${height}`;
  block.classList.toggle("room-compact", width === 1);
  block.classList.toggle("room-short", height === 1);
}
function createRoomBlock(room, index) {
  const messiness = roomMessiness(room);
  const article = document.createElement("article");
  article.className = `unit-room ${cleanlinessState(messiness)}`;
  article.dataset.roomId = room.id;
  article.dataset.slot = index;
  article.style.setProperty("--room-color", roomColor(room));
  placeRoomBlock(article, roomBounds(room, index));

  const badge = document.createElement("span");
  badge.className = `owner-badge${room.owners.length > 1 ? " shared" : ""}`;
  badge.textContent = room.owners.length ? room.owners.map(owner => PEOPLE[owner].initial).join("") : "—";
  const dot = document.createElement("span");
  dot.className = room.sensorOnline ? "live-pulse" : "room-offline-dot";
  dot.setAttribute("aria-hidden", "true");

  const select = document.createElement("button");
  select.type = "button";
  select.className = "room-select";
  select.dataset.openRoom = room.id;
  select.setAttribute("aria-label", `${room.name}, ${room.sensorOnline ? cleanlinessLabel(messiness) + ", sensor online" : "sensor not monitored"}`);
  select.setAttribute("aria-keyshortcuts", "ArrowLeft ArrowRight ArrowUp ArrowDown");
  const title = document.createElement("b");
  title.textContent = room.name;
  select.append(title);

  const resize = document.createElement("button");
  resize.type = "button";
  resize.className = "room-resize";
  resize.setAttribute("aria-label", `Resize ${room.name}`);
  resize.setAttribute("aria-keyshortcuts", "ArrowLeft ArrowRight ArrowUp ArrowDown");
  resize.innerHTML = '<span aria-hidden="true">◢</span>';
  article.append(badge, dot, select, resize);
  return article;
}
function renderUnitPlan() {
  cancelRoomGesture();
  const floor = activeFloor();
  floorUI.floorSelect.replaceChildren(...state.floors.map(item => new Option(item.name, item.id)));
  floorUI.floorSelect.value = floor.id;
  floorUI.deleteFloorButton.disabled = state.floors.length <= 1;
  els.addRoomButton.disabled = !firstRoomSpot(floor.slots);
  els.unitPlan.setAttribute("aria-label", `${floor.name} floor plan`);
  const blocks = floor.slots.flatMap((room, index) => room ? [createRoomBlock(room, index)] : []);
  els.unitPlan.replaceChildren(...blocks);
}
const sinkFrames = {
  "state-clean": {file:"sink-messiness-20.jpg", alt:"Mostly clear kitchen sink with a green sensor light", camera:"clean", cameraAlt:"Overhead camera view of a mostly clear sink"},
  "state-watch": {file:"sink-messiness-50.jpg", alt:"Kitchen sink with a few dishes and an amber sensor light", camera:"watch", cameraAlt:"Overhead camera view of several dishes in the sink"},
  "state-care": {file:"sink-messiness-80.jpg", alt:"Kitchen sink full of dishes with a red sensor light", camera:"needs-attention", cameraAlt:"Overhead camera view of a sink full of dishes"}
};
const roomCamera = document.querySelector("#roomCamera");
const roomCameraVideo = document.querySelector("#roomCameraVideo");
const reducedCameraMotion = matchMedia("(prefers-reduced-motion: reduce)");
const roomStatusGrid = document.querySelector("#roomStatusGrid");
const roomSensorDot = document.querySelector("#roomSensorDot");
const roomSensorAvailability = document.querySelector("#roomSensorAvailability");

function setSinkFrame(image, status) {
  const {file, alt} = sinkFrames[status];
  const src = `${ASSET_BASE}${file}`;
  if (image.getAttribute("src") !== src) image.src = src;
  image.alt = alt;
}

function updateCameraPlayback() {
  if (els.roomDetail.hidden || roomCamera.hidden || reducedCameraMotion.matches) {
    roomCameraVideo.pause();
    return;
  }
  roomCameraVideo.play().catch(() => {}); // The poster stays available if playback is blocked.
}
reducedCameraMotion.addEventListener("change", updateCameraPlayback);

function renderRoomDetail(roomId){
  const room = roomById(roomId);
  if (!room) return;
  const messiness = roomMessiness(room);
  const status = cleanlinessState(messiness);
  renderRoomColor(room);
  els.roomDetailTitle.textContent = room.name;
  els.roomDetailState.className = `room-detail-state ${status}`;
  els.roomDetailState.textContent = cleanlinessLabel(messiness);
  roomSensorDot.classList.toggle("is-online", room.sensorOnline);
  roomSensorDot.classList.toggle("is-offline", !room.sensorOnline);
  roomSensorAvailability.textContent = room.sensorOnline ? "Online" : "Not monitored";

  const hasCamera = room.id === "kitchen" && room.sensorOnline;
  roomCamera.hidden = !hasCamera;
  roomStatusGrid.classList.toggle("has-camera", hasCamera);
  if (hasCamera) {
    const {camera, cameraAlt} = sinkFrames[status];
    const source = `${ASSET_BASE}sink-camera-${camera}`;
    roomCameraVideo.setAttribute("aria-label", cameraAlt);
    if (roomCameraVideo.getAttribute("poster") !== `${source}.jpg`) {
      roomCameraVideo.poster = `${source}.jpg`;
    }
    if (roomCameraVideo.getAttribute("src") !== `${source}.mp4`) {
      roomCameraVideo.src = `${source}.mp4`;
    }
  }
  updateCameraPlayback();
  els.roomOwnerOptions.querySelectorAll("[data-owner-id]").forEach(button=>button.setAttribute("aria-pressed",String(room.owners.includes(button.dataset.ownerId))));els.ownerEmptyNote.hidden=room.owners.length>0;
}
function showRoomDetail(roomId){
  roomColorSetting.open = false;
  const room=roomById(roomId),block=els.unitPlan.querySelector(`[data-room-id="${roomId}"]`);if(!room||!block)return;state.activeRoomId=roomId;renderRoomDetail(roomId);
  const swap=()=>{block.style.viewTransitionName="";els.spacesMapStage.hidden=true;els.roomDetail.hidden=false;els.roomDetail.style.viewTransitionName="active-room";updateCameraPlayback();};
  if(document.startViewTransition&&!matchMedia("(prefers-reduced-motion: reduce)").matches){block.style.viewTransitionName="active-room";const transition=document.startViewTransition(swap);transition.finished.finally(()=>{els.roomDetail.style.viewTransitionName="";els.roomDetailBack.focus();});}else{swap();els.roomDetailBack.focus();}
}
function closeRoomDetail(restoreFocus=true){
  if(!state.activeRoomId){els.roomDetail.hidden=true;els.spacesMapStage.hidden=false;return;}const roomId=state.activeRoomId,block=els.unitPlan.querySelector(`[data-room-id="${roomId}"]`);state.activeRoomId=null;
  const swap=()=>{els.roomDetail.style.viewTransitionName="";els.roomDetail.hidden=true;els.spacesMapStage.hidden=false;updateCameraPlayback();if(block)block.style.viewTransitionName="active-room";};
  const finish=()=>{if(block)block.style.viewTransitionName="";if(restoreFocus)block?.querySelector(".room-select")?.focus();};
  if(document.startViewTransition&&!matchMedia("(prefers-reduced-motion: reduce)").matches){els.roomDetail.style.viewTransitionName="active-room";document.startViewTransition(swap).finished.finally(finish);}else{swap();finish();}
}
function renderBoardRooms() {
  const groups = document.createDocumentFragment();
  for (const floor of state.floors) {
    const rooms = floor.slots.filter(Boolean);
    if (!rooms.length) continue;
    if (state.floors.length > 1) {
      const heading = document.createElement("h5");
      heading.textContent = floor.name;
      groups.append(heading);
    }
    const grid = document.createElement("div");
    grid.className = "room-widget-grid";
    for (const room of rooms) {
      const messiness = roomMessiness(room);
      const button = document.createElement("button");
      button.type = "button";
      button.className = `room-widget ${cleanlinessState(messiness)}`;
      button.dataset.floorId = floor.id;
      button.dataset.roomId = room.id;
      const name = document.createElement("strong");
      name.textContent = room.name;
      const status = document.createElement("span");
      status.className = "room-widget-status";
      status.textContent = cleanlinessLabel(messiness);
      button.append(name, status);
      grid.append(button);
    }
    groups.append(grid);
  }
  if (!groups.hasChildNodes()) {
    const empty = document.createElement("p");
    empty.className = "room-widget-empty";
    empty.textContent = "Add a room in Spaces to see its status here.";
    groups.append(empty);
  }
  const focusedRoom = els.boardRooms.contains(document.activeElement) ? document.activeElement.dataset.roomId : null;
  els.boardRooms.replaceChildren(groups);
  if (focusedRoom) {
    [...els.boardRooms.querySelectorAll(".room-widget")].find(widget => widget.dataset.roomId === focusedRoom)?.focus({preventScroll:true});
  }
}

els.boardRooms.addEventListener("click", event => {
  const widget = event.target.closest(".room-widget");
  if (!widget) return;
  selectFloor(widget.dataset.floorId);
  setView("spaces");
  showRoomDetail(widget.dataset.roomId);
});

function updateSpaces(messiness) {
  state.roomMessiness = messiness;
  setSinkFrame(els.photo, cleanlinessState(messiness));
  renderUnitPlan();
  if (state.activeView === "board") renderBoardRooms();
  if (state.activeRoomId === "kitchen") renderRoomDetail("kitchen");
}
function renderAppHeading() {
  const {activeView, spaceName} = state;
  if (activeView === "thanks") {
    els.title.textContent = "Thanks";
  } else {
    els.title.textContent = spaceName;
  }
  els.spaces.setAttribute("aria-label", `${spaceName} spaces and ownership`);
}

function setView(view){
  if(view!=="spaces"){state.activeRoomId=null;els.roomDetail.hidden=true;els.spacesMapStage.hidden=false;updateCameraPlayback();}
  state.activeView=view;const onBoard=view==="board",onSpaces=view==="spaces";els.roomOverview.hidden=!onBoard;els.requestsPanel.hidden=!onBoard;els.feedLabel.hidden=!onBoard;els.feed.hidden=!onBoard;els.requestButton.hidden=!onBoard;els.renameSpaceButton.hidden=!onSpaces;els.spaces.hidden=!onSpaces;els.thanks.hidden=view!=="thanks";renderAppHeading();if(onBoard)renderBoardRooms();if(onSpaces)renderUnitPlan();document.querySelectorAll(".nav-tab").forEach(button=>{const selected=button.dataset.view===view;button.classList.toggle("is-selected",selected);button.setAttribute("aria-pressed",String(selected));});
}

function setStep(nextStep){
  state.step=nextStep; document.querySelectorAll(".step").forEach((step,index)=>step.classList.toggle("is-active",index<=nextStep)); els.scene.className="kitchen"; [els.empty,els.alert,els.clean,els.recognition].forEach(card=>card.hidden=true);
  if(nextStep===0){ clearDemoThanks(); renderRecognitionLifecycle(); updateSpaces(20); els.surfaceStatus.textContent="Clean"; els.readingCaption.textContent="No action needed"; els.narration.textContent="The sink is mostly clear, and the physical sensor shows green."; els.action.textContent="Add a few dishes"; els.action.disabled=false; }
  if(nextStep===1){ updateSpaces(50); els.surfaceStatus.textContent="Watch"; els.readingCaption.textContent="Clutter detected"; els.narration.textContent="The sensor turns amber and monitors whether the clutter persists."; els.action.textContent="Add more dishes"; }
  if(nextStep===2){ updateSpaces(80); els.alert.hidden=false; els.surfaceStatus.textContent="Needs attention"; els.readingCaption.textContent="Household alert sent"; els.narration.textContent="The red sensor state triggers a neutral household prompt."; els.action.textContent="Simulate Jordan cleaning"; els.action.disabled=false; }
  if(nextStep===3){ recordCleanupThanks(); updateSpaces(20); els.scene.classList.add("is-clean"); els.surfaceStatus.textContent="Clean"; els.readingCaption.textContent="Jordan recognized"; els.narration.textContent="The system identified Jordan and posted recognition automatically."; els.action.textContent="Replay scenario"; els.action.disabled=false; }
}

function openRoomNameDialog(mode){
  state.roomNameMode=mode;const room=state.activeRoomId?roomById(state.activeRoomId):null;els.roomNameHeading.textContent=mode==="add"?"Add a room":"Rename room";els.roomNameSubmit.textContent=mode==="add"?"Add room":"Save name";els.roomNameInput.value=mode==="rename"&&room?room.name:"";els.roomNameDialog.showModal();els.roomNameInput.focus();
}
function selectFloor(id) {
  state.activeFloorId = id;
  floorUI.floorFeedback.textContent = "";
  saveSpaceLayout();
  renderUnitPlan();
}
floorUI.floorSelect.addEventListener("change", () => selectFloor(floorUI.floorSelect.value));
floorUI.addFloorButton.addEventListener("click", () => {
  floorUI.addFloorForm.reset();
  floorUI.addFloorDialog.showModal();
});
floorUI.addFloorForm.addEventListener("submit", event => {
  event.preventDefault();
  const name = floorUI.floorNameInput.value.trim();
  if (!name) return;
  const floor = {id:makeId(), name, slots:Array(SLOTS_PER_FLOOR).fill(null)};
  state.floors.push(floor);
  selectFloor(floor.id);
  floorUI.addFloorDialog.close();
  floorUI.floorSelect.focus();
});
floorUI.deleteFloorButton.addEventListener("click", () => {
  if (state.floors.length <= 1) return;
  const floor = activeFloor();
  const count = floor.slots.filter(Boolean).length;
  floorUI.deleteFloorSummary.textContent = `This will remove ${floor.name} and its ${count} ${count === 1 ? "room" : "rooms"} from your layout.`;
  floorUI.deleteFloorDialog.showModal();
});
floorUI.deleteFloorForm.addEventListener("submit", event => {
  event.preventDefault();
  if (state.floors.length <= 1) return;
  const index = state.floors.indexOf(activeFloor());
  state.floors.splice(index, 1);
  selectFloor(state.floors[Math.max(0, index - 1)].id);
  floorUI.deleteFloorDialog.close();
  floorUI.floorSelect.focus();
});

els.renameSpaceButton.addEventListener("click",()=>{els.spaceNameInput.value=state.spaceName;els.spaceNameDialog.showModal();els.spaceNameInput.focus();});
els.spaceNameForm.addEventListener("submit",event=>{event.preventDefault();const name=els.spaceNameInput.value.trim();if(!name)return;state.spaceName=name;saveSpaceLayout();renderAppHeading();els.spaceNameDialog.close();els.renameSpaceButton.focus();});
els.addRoomButton.addEventListener("click", () => openRoomNameDialog("add"));
els.renameRoomButton.addEventListener("click", () => openRoomNameDialog("rename"));
els.roomNameForm.addEventListener("submit", event => {
  event.preventDefault();
  const name = els.roomNameInput.value.trim();
  if (!name) return;
  if (state.roomNameMode === "add") {
    const {slots} = activeFloor();
    const bounds = firstRoomSpot(slots);
    if (!bounds) return;
    const room = {id:makeId(), name, bounds, messiness:0, sensorOnline:false, sensorNote:"No live sensor installed", owners:[]};
    const index = slots.indexOf(null);
    if (index < 0) slots.push(room);
    else slots[index] = room;
    saveSpaceLayout();
    renderUnitPlan();
    els.roomNameDialog.close();
    focusRoom(room.id);
    return;
  }
  const room = roomById(state.activeRoomId);
  if (room) {
    room.name = name;
    saveSpaceLayout();
    renderUnitPlan();
    renderRoomDetail(room.id);
  }
  els.roomNameDialog.close();
  els.renameRoomButton.focus();
});

function focusRoom(id, resize = false) {
  const block = [...els.unitPlan.children].find(item => item.dataset.roomId === id);
  block?.querySelector(resize ? ".room-resize" : ".room-select")?.focus({preventScroll:true});
}
function commitRoomBounds(floor, index, box, resize) {
  if (floor !== activeFloor() || !canPlaceRoom(floor.slots, index, box)) return;
  const room = floor.slots[index];
  room.bounds = box;
  saveSpaceLayout();
  renderUnitPlan();
  focusRoom(room.id, resize);
  floorUI.floorFeedback.textContent = resize
    ? `${room.name}, ${box.width} by ${box.height}`
    : `${room.name}, column ${box.x + 1}, row ${box.y + 1}`;
}
function shiftedRoomBounds(box, dx, dy, resize) {
  return resize
    ? {...box, width:Math.max(1, box.width + dx), height:Math.max(1, box.height + dy)}
    : {...box, x:box.x + dx, y:box.y + dy};
}

let roomGesture = null;
let suppressRoomClick = false;
function cancelRoomGesture() {
  if (!roomGesture) return;
  const gesture = roomGesture;
  roomGesture = null;
  gesture.preview?.remove();
  gesture.block.classList.remove("room-dragging");
  if (gesture.control.hasPointerCapture(gesture.pointerId)) {
    gesture.control.releasePointerCapture(gesture.pointerId);
  }
}
els.unitPlan.addEventListener("pointerdown", event => {
  const control = event.target.closest(".room-select, .room-resize");
  if (!control || !event.isPrimary || event.button !== 0) return;
  suppressRoomClick = false;
  const block = control.closest(".unit-room");
  const index = Number(block.dataset.slot);
  const floor = activeFloor();
  roomGesture = {
    control, block, index, floor, pointerId:event.pointerId,
    startX:event.clientX, startY:event.clientY, resize:control.classList.contains("room-resize"),
    start:roomBounds(floor.slots[index], index), preview:null, candidate:null
  };
  control.setPointerCapture(event.pointerId);
});
els.unitPlan.addEventListener("pointermove", event => {
  const gesture = roomGesture;
  if (!gesture || event.pointerId !== gesture.pointerId) return;
  const dx = event.clientX - gesture.startX;
  const dy = event.clientY - gesture.startY;
  if (!gesture.preview && Math.hypot(dx,dy) < 5) return;
  if (!gesture.preview) {
    gesture.preview = document.createElement("div");
    gesture.preview.className = "room-placement";
    gesture.preview.setAttribute("aria-hidden", "true");
    els.unitPlan.append(gesture.preview);
    gesture.block.classList.add("room-dragging");
  }
  const x = Math.round(dx * FLOOR_GRID_SIZE / els.unitPlan.clientWidth);
  const y = Math.round(dy * FLOOR_GRID_SIZE / els.unitPlan.clientHeight);
  const box = shiftedRoomBounds(gesture.start, x, y, gesture.resize);
  const allowed = canPlaceRoom(gesture.floor.slots, gesture.index, box);
  gesture.candidate = allowed ? box : null;
  const previewBox = {
    width:Math.min(box.width, FLOOR_GRID_SIZE), height:Math.min(box.height, FLOOR_GRID_SIZE),
    x:Math.max(0, Math.min(box.x, FLOOR_GRID_SIZE - box.width)),
    y:Math.max(0, Math.min(box.y, FLOOR_GRID_SIZE - box.height))
  };
  placeRoomBlock(gesture.preview, previewBox);
  gesture.preview.classList.toggle("is-blocked", !allowed);
});
els.unitPlan.addEventListener("pointerup", event => {
  const gesture = roomGesture;
  if (!gesture || event.pointerId !== gesture.pointerId) return;
  suppressRoomClick = Boolean(gesture.preview);
  cancelRoomGesture();
  if (gesture.candidate) commitRoomBounds(gesture.floor, gesture.index, gesture.candidate, gesture.resize);
});
for (const name of ["pointercancel", "lostpointercapture"]) {
  els.unitPlan.addEventListener(name, event => {
    if (roomGesture?.pointerId === event.pointerId) cancelRoomGesture();
  });
}
els.unitPlan.addEventListener("click", event => {
  const button = event.target.closest(".room-select");
  if (button && (!suppressRoomClick || event.detail === 0)) showRoomDetail(button.dataset.openRoom);
  suppressRoomClick = false;
});
const roomDirections = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]};
els.unitPlan.addEventListener("keydown", event => {
  const control = event.target.closest(".room-select, .room-resize");
  if (!control || !Object.hasOwn(roomDirections, event.key)) return;
  event.preventDefault();
  const index = Number(control.closest(".unit-room").dataset.slot);
  const floor = activeFloor();
  const [dx,dy] = roomDirections[event.key];
  const resize = control.classList.contains("room-resize");
  const box = shiftedRoomBounds(roomBounds(floor.slots[index], index), dx, dy, resize);
  commitRoomBounds(floor, index, box, resize);
});
els.roomDetailBack.addEventListener("click",()=>closeRoomDetail());
const deleteRoomDialog = document.querySelector("#deleteRoomDialog");
document.querySelector("#deleteRoomButton").addEventListener("click", () => {
  const room = roomById(state.activeRoomId);
  if (!room) return;
  document.querySelector("#deleteRoomTitle").textContent = `Delete ${room.name}?`;
  deleteRoomDialog.showModal();
});
document.querySelector("#deleteRoomForm").addEventListener("submit", event => {
  event.preventDefault();
  const {slots} = activeFloor();
  const index = slots.findIndex(room => room?.id === state.activeRoomId);
  if (index < 0) return;
  slots[index] = null;
  state.activeRoomId = null;
  els.roomDetail.hidden = true;
  els.spacesMapStage.hidden = false;
  updateCameraPlayback();
  saveSpaceLayout();
  renderUnitPlan();
  deleteRoomDialog.close();
  els.addRoomButton.focus();
});
function setRoomColor(color) {
  const room = roomById(state.activeRoomId);
  if (!room) return;
  room.color = roomColor({color});
  saveSpaceLayout();
  renderUnitPlan();
  renderRoomColor(room);
}
roomColorSwatches.addEventListener("click", event => {
  const swatch = event.target.closest(".room-color-swatch");
  if (swatch) setRoomColor(swatch.dataset.color);
});
roomColorInput.addEventListener("change", () => setRoomColor(roomColorInput.value));
els.roomOwnerOptions.addEventListener("click",event=>{const button=event.target.closest("[data-owner-id]"),room=roomById(state.activeRoomId);if(!button||!room)return;const owner=button.dataset.ownerId,index=room.owners.indexOf(owner);if(index>=0)room.owners.splice(index,1);else room.owners.push(owner);saveSpaceLayout();renderUnitPlan();renderRoomDetail(room.id);});
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&state.activeView==="spaces"&&state.activeRoomId&&!document.querySelector("dialog[open]"))closeRoomDetail();});

els.requestButton.addEventListener("click",()=>{ els.requestForm.reset(); els.requestError.hidden=true; els.charCount.textContent="0 / 160"; els.requestDialog.showModal(); els.requestText.focus(); });
els.requestText.addEventListener("input",()=>{els.charCount.textContent=`${els.requestText.value.length} / 160`;els.requestError.hidden=true;});
els.requestForm.addEventListener("submit", event => {
  event.preventDefault();
  const text = els.requestText.value.trim();
  if (!text) {
    els.requestError.textContent = "Enter a short request before posting.";
    els.requestError.hidden = false;
    els.requestText.focus();
    return;
  }
  const data = new FormData(els.requestForm);
  const sender = data.get("sender");
  const anonymous = sender === "anonymous";
  const request = {
    id:makeId(), source:"manual", text, urgency:data.get("urgency"),
    createdBy:anonymous ? null : sender, createdAnonymously:anonymous,
    createdAt:new Date().toISOString(), status:"open",
    completedBy:null, completedAnonymously:false, completedAt:null
  };
  state.requests.push(request);
  saveRequests();
  renderRequests();
  const title = anonymous ? "Thanks for posting a request" : `Thanks, ${personName(sender)}, for posting a request`;
  const card = createThanksHistoryCard({id:`posted-${request.id}`, title, occurredAt:request.createdAt});
  const summary = document.createElement("p");
  summary.textContent = request.text;
  card.querySelector(".reaction-row").before(summary);
  addDemoThanks(card);
  els.requestDialog.close();
  els.requestButton.focus();
});
els.requestList.addEventListener("click",event=>{const button=event.target.closest("[data-complete-request]");if(!button)return;const request=state.requests.find(item=>item.id===button.dataset.completeRequest&&item.status==="open");if(!request)return;state.completionRequestId=request.id;els.completionTask.textContent=request.text;els.completionForm.reset();els.completionDialog.showModal();});
els.completionForm.addEventListener("submit",event=>{event.preventDefault();const request=state.requests.find(item=>item.id===state.completionRequestId&&item.status==="open");if(!request){els.completionDialog.close();return;}const completer=new FormData(els.completionForm).get("completer"),anonymous=completer==="anonymous";request.status="completed";request.completedBy=anonymous?null:completer;request.completedAnonymously=anonymous;request.completedAt=new Date().toISOString();state.completionRequestId=null;saveRequests();renderRequests();els.completionDialog.close();els.requestButton.focus();});
document.querySelectorAll("[data-close-dialog]").forEach(button=>button.addEventListener("click",()=>document.querySelector(`#${button.dataset.closeDialog}`).close()));
els.action.addEventListener("click", () => {
  if (state.step === 0) setStep(1);
  else if (state.step === 1) setStep(2);
  else if (state.step === 2 && cleaningTimer === null) {
    els.action.disabled = true;
    els.action.textContent = "Cleaning…";
    cleaningTimer = setTimeout(() => {
      cleaningTimer = null;
      setStep(3);
    }, 900);
  } else if (state.step === 3) setStep(0);
});
document.querySelector("#resetButton").addEventListener("click",()=>{setView("board");setStep(0);});
const sensorButton=document.querySelector("#sensorInfoButton"),sensorDetail=document.querySelector("#sensorDetail");sensorButton.addEventListener("click",()=>{sensorDetail.hidden=!sensorDetail.hidden;sensorButton.setAttribute("aria-expanded",String(!sensorDetail.hidden));});
document.querySelectorAll(".nav-tab").forEach(button=>button.addEventListener("click",()=>setView(button.dataset.view)));
document.addEventListener("click", event => {
  const button = event.target.closest("[data-reaction]");
  const card = button?.closest(".feed-card");
  if (!card || card.dataset.reacted === "true") return;
  const copies = card.dataset.messageId === "sink-clean"
    ? document.querySelectorAll('[data-message-id="sink-clean"]') : [card];
  for (const copy of copies) {
    copy.dataset.reacted = "true";
    for (const reaction of copy.querySelectorAll("[data-reaction]")) {
      if (reaction.dataset.reaction !== button.dataset.reaction) {
        reaction.disabled = true;
        continue;
      }
      const count = reaction.querySelector("span");
      if (count) count.textContent = String(Number(count.textContent) + 1);
      else reaction.textContent = "Thanks sent ✓";
      reaction.classList.add("is-chosen");
      reaction.setAttribute("aria-pressed", "true");
    }
  }
});

setInterval(()=>{updateActivityAges();if([...els.recognitionFeed.querySelectorAll(":scope > .feed-card:not([hidden])")].some(card=>ageMs(card.dataset.occurredAt)>=DAY_MS))renderRecognitionLifecycle();},60*1000);
saveRequests(); renderRequests(); renderUnitPlan(); setView("board"); setStep(0);
