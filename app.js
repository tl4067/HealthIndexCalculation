const STORAGE_KEYS = {
  legacyProfile: "health_profile_v1",
  profiles: "health_profiles_v2",
  activeProfile: "health_active_profile_v2",
  history: "health_history_v1",
  uiTweaks: "health_ui_tweaks_v1"
};

const DEFAULT_PROFILE_OPTION = "__current__";
const UI_THEMES = ["clinic", "slate", "sunrise"];
const UI_DENSITIES = ["comfortable", "compact"];
const DEFAULT_UI_TWEAKS = {
  themeMode: "clinic",
  densityMode: "comfortable",
  motionEnabled: true,
  panelOpen: false
};

const state = {
  currentStep: 1,
  unitSystem: "metric",
  history: [],
  latestResult: null,
  chart: null,
  profiles: {},
  activeProfileName: "",
  uiTweaks: { ...DEFAULT_UI_TWEAKS }
};

const activityLabels = {
  "1.2": "久坐",
  "1.375": "轻量活动",
  "1.55": "中等活动",
  "1.725": "高强度活动",
  "1.9": "竞技/重体力"
};

const refs = {
  form: document.getElementById("healthForm"),
  formError: document.getElementById("formError"),
  unitSystem: document.getElementById("unitSystem"),
  steps: Array.from(document.querySelectorAll(".form-step")),
  stepButtons: Array.from(document.querySelectorAll(".step")),
  prevStepBtn: document.getElementById("prevStepBtn"),
  nextStepBtn: document.getElementById("nextStepBtn"),
  saveProfileBtn: document.getElementById("saveProfileBtn"),
  loadProfileBtn: document.getElementById("loadProfileBtn"),
  deleteProfileBtn: document.getElementById("deleteProfileBtn"),
  profileSelector: document.getElementById("profileSelector"),
  clearHistoryBtn: document.getElementById("clearHistoryBtn"),
  exportPdfBtn: document.getElementById("exportPdfBtn"),
  exportImageBtn: document.getElementById("exportImageBtn"),
  printBtn: document.getElementById("printBtn"),
  historyTableBody: document.getElementById("historyTableBody"),
  trendCanvas: document.getElementById("trendChart"),
  historyProfileFilter: document.getElementById("historyProfileFilter"),
  historyRangeFilter: document.getElementById("historyRangeFilter"),
  reportArea: document.getElementById("reportArea"),
  tweaksToggle: document.getElementById("tweaksToggle"),
  tweaksPanel: document.getElementById("tweaksPanel"),
  themeMode: document.getElementById("themeMode"),
  densityMode: document.getElementById("densityMode"),
  motionToggle: document.getElementById("motionToggle")
};

document.addEventListener("DOMContentLoaded", init);

function init() {
  initUiTweaks();
  attachEvents();
  loadProfiles();
  loadHistory();
  loadProfile(true);
  updateUnitLabels();
  refreshProfileSelectorOptions();
  refreshHistoryFilterOptions();
  showStep(1);
  renderHistory();
}

function attachEvents() {
  refs.form.addEventListener("submit", onCalculate);
  refs.prevStepBtn.addEventListener("click", () => showStep(Math.max(1, state.currentStep - 1)));
  refs.nextStepBtn.addEventListener("click", () => showStep(Math.min(4, state.currentStep + 1)));
  refs.stepButtons.forEach((button) => {
    button.addEventListener("click", () => showStep(Number(button.dataset.stepTarget)));
  });

  refs.unitSystem.addEventListener("change", (event) => {
    const newUnit = event.target.value;
    convertAllUnitFields(state.unitSystem, newUnit);
    state.unitSystem = newUnit;
    updateUnitLabels();
  });

  refs.profileSelector.addEventListener("change", handleProfileSelectionChange);
  refs.saveProfileBtn.addEventListener("click", saveProfile);
  refs.loadProfileBtn.addEventListener("click", () => loadProfile(false));
  refs.deleteProfileBtn.addEventListener("click", deleteProfile);

  refs.historyProfileFilter.addEventListener("change", renderHistory);
  refs.historyRangeFilter.addEventListener("change", renderHistory);
  refs.clearHistoryBtn.addEventListener("click", clearHistory);

  refs.exportPdfBtn.addEventListener("click", () => {
    exportPdfReport();
  });
  refs.exportImageBtn.addEventListener("click", () => {
    exportImageReport();
  });
  refs.printBtn.addEventListener("click", () => window.print());
}

function initUiTweaks() {
  state.uiTweaks = loadUiTweaks();
  applyUiTweaks({ refreshChart: false });
  syncUiTweakControls();

  if (refs.tweaksToggle && refs.tweaksPanel) {
    toggleTweaksPanel(Boolean(state.uiTweaks.panelOpen));
    refs.tweaksToggle.addEventListener("click", () => {
      const currentlyOpen = refs.tweaksToggle.getAttribute("aria-expanded") === "true";
      state.uiTweaks.panelOpen = !currentlyOpen;
      toggleTweaksPanel(!currentlyOpen);
      persistUiTweaks();
    });
  }

  if (refs.themeMode) {
    refs.themeMode.addEventListener("change", (event) => {
      state.uiTweaks.themeMode = event.target.value;
      applyUiTweaks({ refreshChart: true });
      persistUiTweaks();
    });
  }

  if (refs.densityMode) {
    refs.densityMode.addEventListener("change", (event) => {
      state.uiTweaks.densityMode = event.target.value;
      applyUiTweaks({ refreshChart: true });
      persistUiTweaks();
    });
  }

  if (refs.motionToggle) {
    refs.motionToggle.addEventListener("change", (event) => {
      state.uiTweaks.motionEnabled = event.target.checked;
      applyUiTweaks({ refreshChart: false });
      persistUiTweaks();
    });
  }
}

function loadUiTweaks() {
  const fallback = { ...DEFAULT_UI_TWEAKS };
  const raw = localStorage.getItem(STORAGE_KEYS.uiTweaks);
  if (!raw) {
    return fallback;
  }

  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return fallback;
    }

    const themeMode = UI_THEMES.includes(parsed.themeMode) ? parsed.themeMode : fallback.themeMode;
    const densityMode = UI_DENSITIES.includes(parsed.densityMode) ? parsed.densityMode : fallback.densityMode;

    return {
      themeMode,
      densityMode,
      motionEnabled: typeof parsed.motionEnabled === "boolean" ? parsed.motionEnabled : fallback.motionEnabled,
      panelOpen: typeof parsed.panelOpen === "boolean" ? parsed.panelOpen : fallback.panelOpen
    };
  } catch (error) {
    return fallback;
  }
}

function persistUiTweaks() {
  localStorage.setItem(STORAGE_KEYS.uiTweaks, JSON.stringify(state.uiTweaks));
}

function applyUiTweaks({ refreshChart = false } = {}) {
  document.documentElement.dataset.themeMode = state.uiTweaks.themeMode;
  document.documentElement.dataset.densityMode = state.uiTweaks.densityMode;
  document.documentElement.dataset.motion = state.uiTweaks.motionEnabled ? "on" : "off";

  if (refreshChart && refs.historyTableBody) {
    renderHistory();
  }
}

function syncUiTweakControls() {
  if (refs.themeMode) {
    refs.themeMode.value = state.uiTweaks.themeMode;
  }
  if (refs.densityMode) {
    refs.densityMode.value = state.uiTweaks.densityMode;
  }
  if (refs.motionToggle) {
    refs.motionToggle.checked = state.uiTweaks.motionEnabled;
  }
}

function toggleTweaksPanel(open) {
  if (!refs.tweaksPanel || !refs.tweaksToggle) {
    return;
  }

  refs.tweaksPanel.hidden = !open;
  refs.tweaksToggle.setAttribute("aria-expanded", open ? "true" : "false");
}

function showStep(stepNumber) {
  state.currentStep = stepNumber;
  refs.steps.forEach((step) => {
    const shouldShow = Number(step.dataset.step) === stepNumber;
    step.hidden = !shouldShow;
    step.classList.toggle("active", shouldShow);
  });

  refs.stepButtons.forEach((button) => {
    const active = Number(button.dataset.stepTarget) === stepNumber;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", active ? "true" : "false");
  });

  refs.prevStepBtn.disabled = stepNumber === 1;
  refs.nextStepBtn.disabled = stepNumber === 4;
}

function updateUnitLabels() {
  const lengthUnit = state.unitSystem === "metric" ? "cm" : "in";
  const weightUnit = state.unitSystem === "metric" ? "kg" : "lb";

  document.querySelectorAll("[data-unit='length']").forEach((el) => {
    el.textContent = lengthUnit;
  });
  document.querySelectorAll("[data-unit='weight']").forEach((el) => {
    el.textContent = weightUnit;
  });
}

function convertAllUnitFields(oldUnit, newUnit) {
  if (oldUnit === newUnit) {
    return;
  }

  const fieldIds = ["height", "weight", "waist", "neck", "hip", "abdomen"];
  fieldIds.forEach((id) => {
    const input = document.getElementById(id);
    const value = parseFloat(input.value);
    if (!Number.isFinite(value)) {
      return;
    }

    let converted = value;
    if (id === "weight") {
      converted = oldUnit === "metric" ? kgToLb(value) : lbToKg(value);
    } else {
      converted = oldUnit === "metric" ? cmToIn(value) : inToCm(value);
    }
    input.value = round(converted, 2);
  });
}

function onCalculate(event) {
  event.preventDefault();
  refs.formError.textContent = "";

  const data = collectInputData();
  if (!data.name && state.activeProfileName) {
    data.name = state.activeProfileName;
    document.getElementById("name").value = state.activeProfileName;
  }

  const validationError = validateData(data);
  if (validationError) {
    refs.formError.textContent = validationError;
    return;
  }

  const result = runAllCalculations(data);
  state.latestResult = result;
  renderResults(result);

  appendHistory(result);
  saveHistory();
  refreshHistoryFilterOptions();
  renderHistory();
  showStep(4);
}

function collectInputData() {
  const get = (id) => document.getElementById(id).value;
  const getNum = (id) => {
    const value = parseFloat(get(id));
    return Number.isFinite(value) ? value : null;
  };

  return {
    name: get("name").trim(),
    sex: get("sex"),
    age: getNum("age"),
    unitSystem: get("unitSystem"),
    height: getNum("height"),
    weight: getNum("weight"),
    waist: getNum("waist"),
    neck: getNum("neck"),
    hip: getNum("hip"),
    abdomen: getNum("abdomen"),
    sfChest: getNum("sfChest"),
    sfTriceps: getNum("sfTriceps"),
    sfSuprailiac: getNum("sfSuprailiac"),
    sfThigh: getNum("sfThigh"),
    sfAbdomen: getNum("sfAbdomen"),
    biaResistance: getNum("biaResistance"),
    activityFactor: parseFloat(get("activityLevel")),
    goal: get("goal")
  };
}

function validateData(data) {
  if (!data.sex) {
    return "请选择性别。";
  }
  if (!isPositive(data.age)) {
    return "请输入有效年龄。";
  }
  if (!isPositive(data.height) || !isPositive(data.weight)) {
    return "请输入有效身高和体重。";
  }
  if (!isPositive(data.waist) || !isPositive(data.neck)) {
    return "围度数据不完整，请完善腰围和颈围。";
  }
  if (data.sex === "male" && !isPositive(data.abdomen)) {
    return "男性海军法需要腹围，请填写腹围。";
  }
  if (data.sex === "female" && !isPositive(data.hip)) {
    return "女性海军法需要臀围，请填写臀围。";
  }
  return "";
}

function runAllCalculations(input) {
  const metric = toMetric(input);
  const bmi = metric.weightKg / ((metric.heightCm / 100) ** 2);
  const bmiClass = classifyBmi(bmi);

  const navy = calcBodyFatNavy({
    sex: input.sex,
    heightCm: metric.heightCm,
    neckCm: metric.neckCm,
    waistCm: metric.waistCm,
    hipCm: metric.hipCm,
    abdomenCm: metric.abdomenCm
  });

  const jp = calcBodyFatJacksonPollock({
    sex: input.sex,
    age: input.age,
    chest: input.sfChest,
    triceps: input.sfTriceps,
    suprailiac: input.sfSuprailiac,
    thigh: input.sfThigh,
    abdomen: input.sfAbdomen
  });

  const bia = calcBodyFatBiaSim({
    sex: input.sex,
    age: input.age,
    bmi,
    weightKg: metric.weightKg,
    heightCm: metric.heightCm,
    resistance: input.biaResistance
  });

  const bodyFatValues = [navy.value, jp.value, bia.value].filter(Number.isFinite);
  const bodyFatAvg = bodyFatValues.length
    ? bodyFatValues.reduce((sum, value) => sum + value, 0) / bodyFatValues.length
    : null;

  const bodyFatClass = classifyBodyFat(bodyFatAvg, input.sex);
  const idealWeights = calcIdealWeight(metric.heightCm, input.sex);
  const energy = calcEnergyNeeds({
    sex: input.sex,
    age: input.age,
    heightCm: metric.heightCm,
    weightKg: metric.weightKg,
    bodyFat: bodyFatAvg,
    activityFactor: input.activityFactor,
    goal: input.goal
  });

  const waistRisk = classifyWaistRisk(metric.waistCm, input.sex);
  const risk = assessOverallRisk(bmiClass, waistRisk, bodyFatClass);
  const recommendations = generateRecommendations({
    input,
    bmi,
    bmiClass,
    bodyFatAvg,
    bodyFatClass,
    idealWeights,
    energy,
    risk,
    waistRisk,
    biaMode: bia.mode
  });

  return {
    timestamp: new Date().toISOString(),
    profileName: input.name || state.activeProfileName || "匿名",
    sex: input.sex,
    age: input.age,
    metric,
    bmi: round(bmi, 2),
    bmiClass,
    waistRisk,
    risk,
    bodyFat: {
      navy,
      jp,
      bia,
      avg: Number.isFinite(bodyFatAvg) ? round(bodyFatAvg, 2) : null,
      category: bodyFatClass
    },
    idealWeights,
    energy,
    recommendations
  };
}

function toMetric(input) {
  const isMetric = input.unitSystem === "metric";
  return {
    heightCm: isMetric ? input.height : inToCm(input.height),
    weightKg: isMetric ? input.weight : lbToKg(input.weight),
    waistCm: isMetric ? input.waist : inToCm(input.waist),
    neckCm: isMetric ? input.neck : inToCm(input.neck),
    hipCm: isMetric ? input.hip : inToCm(input.hip),
    abdomenCm: isMetric ? input.abdomen : inToCm(input.abdomen)
  };
}

function classifyBmi(bmi) {
  if (bmi < 16) return { label: "重度消瘦", risk: "高", color: "#2d6faa" };
  if (bmi < 17) return { label: "中度消瘦", risk: "中-高", color: "#3f86c5" };
  if (bmi < 18.5) return { label: "轻度消瘦", risk: "中", color: "#6ca4d8" };
  if (bmi < 25) return { label: "正常", risk: "低", color: "#2e9f73" };
  if (bmi < 30) return { label: "超重", risk: "中", color: "#d3a845" };
  if (bmi < 35) return { label: "肥胖 I 级", risk: "中-高", color: "#cb7c4f" };
  if (bmi < 40) return { label: "肥胖 II 级", risk: "高", color: "#b44a4a" };
  return { label: "肥胖 III 级", risk: "极高", color: "#902f2f" };
}

function classifyWaistRisk(waistCm, sex) {
  if (sex === "male") {
    if (waistCm >= 102) return "显著升高";
    if (waistCm >= 94) return "升高";
    return "正常";
  }

  if (waistCm >= 88) return "显著升高";
  if (waistCm >= 80) return "升高";
  return "正常";
}

function assessOverallRisk(bmiClass, waistRisk, bodyFatClass) {
  let score = 0;

  if (bmiClass.risk === "低") score += 0;
  if (bmiClass.risk === "中") score += 1;
  if (bmiClass.risk === "中-高") score += 2;
  if (bmiClass.risk === "高") score += 3;
  if (bmiClass.risk === "极高") score += 4;

  if (waistRisk === "升高") score += 1;
  if (waistRisk === "显著升高") score += 2;

  if (bodyFatClass === "偏高") score += 1;
  if (bodyFatClass === "肥胖级") score += 2;

  if (score <= 1) return "总体风险较低";
  if (score <= 3) return "存在代谢风险，建议生活方式干预";
  if (score <= 5) return "代谢风险较高，建议专业评估";
  return "代谢风险高，建议尽快就医进行系统评估";
}

function calcBodyFatNavy({ sex, heightCm, neckCm, waistCm, hipCm, abdomenCm }) {
  const heightIn = cmToIn(heightCm);
  const neckIn = cmToIn(neckCm);

  if (sex === "male") {
    const abdomenIn = cmToIn(abdomenCm);
    if (abdomenIn <= neckIn) {
      return { value: null, note: "腹围需大于颈围" };
    }

    const value = 86.01 * Math.log10(abdomenIn - neckIn)
      - 70.041 * Math.log10(heightIn)
      + 36.76;
    return { value: round(clamp(value, 2, 60), 2), note: "US Navy" };
  }

  const waistIn = cmToIn(waistCm);
  const hipIn = cmToIn(hipCm);
  if (waistIn + hipIn <= neckIn) {
    return { value: null, note: "腰围+臀围需大于颈围" };
  }

  const value = 163.205 * Math.log10(waistIn + hipIn - neckIn)
    - 97.684 * Math.log10(heightIn)
    - 78.387;
  return { value: round(clamp(value, 10, 65), 2), note: "US Navy" };
}

function calcBodyFatJacksonPollock({ sex, age, chest, triceps, suprailiac, thigh, abdomen }) {
  let density;

  if (sex === "male") {
    if (![chest, thigh, abdomen].every(isPositive)) {
      return { value: null, note: "男性需胸、腹、大腿皮褶" };
    }
    const sum = chest + thigh + abdomen;
    density = 1.10938 - 0.0008267 * sum + 0.0000016 * (sum ** 2) - 0.0002574 * age;
  } else {
    if (![triceps, suprailiac, thigh].every(isPositive)) {
      return { value: null, note: "女性需肱三头、髂上、大腿皮褶" };
    }
    const sum = triceps + suprailiac + thigh;
    density = 1.0994921 - 0.0009929 * sum + 0.0000023 * (sum ** 2) - 0.0001392 * age;
  }

  const bodyFat = (495 / density) - 450;
  return { value: round(clamp(bodyFat, 2, 65), 2), note: "Jackson-Pollock 3-site" };
}

function calcBodyFatBiaSim({ sex, age, bmi, weightKg, heightCm, resistance }) {
  if (isPositive(resistance) && resistance >= 150 && resistance <= 1200) {
    const impedanceIndex = (heightCm ** 2) / resistance;
    const ffm = sex === "male"
      ? -10.678 + 0.262 * weightKg + 0.652 * impedanceIndex + 0.015 * resistance
      : -9.529 + 0.168 * weightKg + 0.696 * impedanceIndex + 0.016 * resistance;
    const bodyFat = ((weightKg - ffm) / weightKg) * 100;

    return {
      value: round(clamp(bodyFat, 2, 65), 2),
      mode: "阻抗模拟"
    };
  }

  const proxy = (1.2 * bmi) + (0.23 * age) - (sex === "male" ? 16.2 : 5.4);
  return {
    value: round(clamp(proxy, 2, 65), 2),
    mode: "BMI 代理"
  };
}

function classifyBodyFat(value, sex) {
  if (!Number.isFinite(value)) {
    return "缺少数据";
  }

  const cuts = sex === "male"
    ? { low: 6, fit: 18, high: 25 }
    : { low: 14, fit: 25, high: 32 };

  if (value < cuts.low) return "偏低";
  if (value < cuts.fit) return "健康";
  if (value < cuts.high) return "偏高";
  return "肥胖级";
}

function calcIdealWeight(heightCm, sex) {
  const heightIn = cmToIn(heightCm);
  const inchesOver5ft = heightIn - 60;

  const calc = (base, perInch) => base + perInch * inchesOver5ft;

  const hamwi = calc(sex === "male" ? 48 : 45.5, sex === "male" ? 2.7 : 2.2);
  const devine = calc(sex === "male" ? 50 : 45.5, 2.3);
  const robinson = calc(sex === "male" ? 52 : 49, sex === "male" ? 1.9 : 1.7);
  const miller = calc(sex === "male" ? 56.2 : 53.1, sex === "male" ? 1.41 : 1.36);

  const values = [hamwi, devine, robinson, miller].map((v) => round(v, 1));
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;

  return {
    hamwi: round(hamwi, 1),
    devine: round(devine, 1),
    robinson: round(robinson, 1),
    miller: round(miller, 1),
    rangeLow: round(mean * 0.9, 1),
    rangeHigh: round(mean * 1.1, 1)
  };
}

function calcEnergyNeeds({ sex, age, heightCm, weightKg, bodyFat, activityFactor, goal }) {
  const bmrHB = sex === "male"
    ? 88.362 + (13.397 * weightKg) + (4.799 * heightCm) - (5.677 * age)
    : 447.593 + (9.247 * weightKg) + (3.098 * heightCm) - (4.33 * age);

  const bmrMSJ = sex === "male"
    ? (10 * weightKg) + (6.25 * heightCm) - (5 * age) + 5
    : (10 * weightKg) + (6.25 * heightCm) - (5 * age) - 161;

  const leanMass = Number.isFinite(bodyFat)
    ? weightKg * (1 - bodyFat / 100)
    : weightKg * 0.75;

  const bmrKM = 370 + (21.6 * leanMass);

  const tdeeHB = bmrHB * activityFactor;
  const tdeeMSJ = bmrMSJ * activityFactor;
  const tdeeKM = bmrKM * activityFactor;
  const tdeeAvg = (tdeeHB + tdeeMSJ + tdeeKM) / 3;

  let adjustment = 0;
  if (goal === "loss") adjustment = -500;
  if (goal === "gain") adjustment = 300;

  return {
    bmrHB: round(bmrHB, 0),
    bmrMSJ: round(bmrMSJ, 0),
    bmrKM: round(bmrKM, 0),
    tdeeAvg: round(tdeeAvg, 0),
    targetCalories: round(tdeeAvg + adjustment, 0)
  };
}

function generateRecommendations({ input, bmi, bmiClass, bodyFatAvg, bodyFatClass, idealWeights, energy, risk, waistRisk, biaMode }) {
  const rec = [];

  rec.push(`当前 BMI 为 ${round(bmi, 1)}（${bmiClass.label}），${risk}。`);

  if (bodyFatClass !== "缺少数据") {
    rec.push(`综合体脂约 ${round(bodyFatAvg, 1)}%，分级为“${bodyFatClass}”。`);
  } else {
    rec.push("体脂参数不足，建议补充皮褶或阻抗数据提高评估精度。");
  }

  rec.push(`腰围风险为“${waistRisk}”，建议持续跟踪腰围变化。`);
  rec.push(`理想体重综合区间约 ${idealWeights.rangeLow} - ${idealWeights.rangeHigh} kg。`);

  const goalText = input.goal === "loss"
    ? "减脂期建议"
    : input.goal === "gain"
      ? "增肌期建议"
      : "维持期建议";
  rec.push(`${goalText}每日热量参考 ${energy.targetCalories} kcal（活动水平：${activityLabels[String(input.activityFactor)]}）。`);

  if (bmi >= 25 || bodyFatClass === "偏高" || bodyFatClass === "肥胖级") {
    rec.push("每周进行 150-300 分钟中等强度有氧，并结合 2-3 次抗阻训练。饮食优先控制高糖与超加工食品摄入。");
  }

  if (bmi < 18.5 || bodyFatClass === "偏低") {
    rec.push("建议增加优质蛋白和复合碳水摄入，逐步提升抗阻训练负荷，避免快速减重。");
  }

  rec.push(`BIA 模拟模式：${biaMode}。建议在同一时间段、相似补水状态下进行重复测量。`);
  rec.push("若合并高血压、糖尿病、甲状腺疾病或孕期，请将结果交由临床医生进行个体化解读。");

  return rec;
}

function renderResults(result) {
  setText("bmiValue", result.bmi.toFixed(2));
  setText("bmiCategory", `${result.bmiClass.label}（风险：${result.bmiClass.risk}）`);
  setText("riskAssessment", `风险评估：${result.risk}`);

  setText("bfNavy", formatPercent(result.bodyFat.navy.value));
  setText("bfJP", formatPercent(result.bodyFat.jp.value));
  setText("bfBia", `${formatPercent(result.bodyFat.bia.value)} (${result.bodyFat.bia.mode})`);
  setText("bfAvg", formatPercent(result.bodyFat.avg));
  setText("bfCategory", `体脂分级：${result.bodyFat.category}`);

  setText("hamwi", formatKg(result.idealWeights.hamwi));
  setText("devine", formatKg(result.idealWeights.devine));
  setText("robinson", formatKg(result.idealWeights.robinson));
  setText("miller", formatKg(result.idealWeights.miller));
  setText("idealRange", `综合建议：${result.idealWeights.rangeLow} - ${result.idealWeights.rangeHigh} kg`);

  setText("bmrHB", `${result.energy.bmrHB} kcal/d`);
  setText("bmrMSJ", `${result.energy.bmrMSJ} kcal/d`);
  setText("bmrKM", `${result.energy.bmrKM} kcal/d`);
  setText("tdeeAvg", `${result.energy.tdeeAvg} kcal/d`);
  setText("targetCalories", `${result.energy.targetCalories} kcal/d`);

  const recommendationList = document.getElementById("recommendationList");
  recommendationList.innerHTML = "";
  result.recommendations.forEach((item) => {
    const li = document.createElement("li");
    li.textContent = item;
    recommendationList.appendChild(li);
  });

  renderBmiMarker(result.bmi);
}

function renderBmiMarker(bmi) {
  const marker = document.getElementById("bmiMarker");
  const min = 12;
  const max = 45;
  const pct = ((clamp(bmi, min, max) - min) / (max - min)) * 100;
  marker.style.left = `${pct}%`;
}

function appendHistory(result) {
  const entry = {
    id: Date.now(),
    timestamp: result.timestamp,
    bmi: result.bmi,
    bodyFat: result.bodyFat.avg,
    weightKg: round(result.metric.weightKg, 2),
    tdee: result.energy.tdeeAvg,
    profileName: result.profileName
  };

  state.history.unshift(entry);
  state.history = state.history.slice(0, 300);
}

function getFilteredHistory() {
  const profileFilter = refs.historyProfileFilter.value;
  const days = refs.historyRangeFilter.value;

  let filtered = state.history.slice();
  if (profileFilter !== "all") {
    filtered = filtered.filter((item) => (item.profileName || "匿名") === profileFilter);
  }

  if (days !== "all") {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - Number(days));
    filtered = filtered.filter((item) => new Date(item.timestamp) >= cutoff);
  }

  return filtered;
}

function renderHistory() {
  refs.historyTableBody.innerHTML = "";
  const filteredHistory = getFilteredHistory();

  if (!filteredHistory.length) {
    const tr = document.createElement("tr");
    tr.innerHTML = "<td colspan='5'>当前筛选条件下暂无记录</td>";
    refs.historyTableBody.appendChild(tr);
    renderChart(filteredHistory);
    return;
  }

  filteredHistory.forEach((item) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${new Date(item.timestamp).toLocaleDateString("zh-CN")}</td>
      <td>${item.bmi.toFixed(2)}</td>
      <td>${Number.isFinite(item.bodyFat) ? item.bodyFat.toFixed(1) : "--"}</td>
      <td>${item.weightKg.toFixed(1)}</td>
      <td>${item.tdee}</td>
    `;
    refs.historyTableBody.appendChild(tr);
  });

  renderChart(filteredHistory);
}

function renderChart(historyData) {
  if (!refs.trendCanvas || !window.Chart) {
    return;
  }

  const palette = getChartPalette();
  const chartTextColor = getCssVar("--text", "#213b35");
  const chartGridColor = colorWithAlpha(getCssVar("--border", "#7b9d97"), 0.5);

  const source = historyData.slice().reverse();
  const labels = source.map((h) => {
    const date = new Date(h.timestamp);
    return `${date.getMonth() + 1}/${date.getDate()}`;
  });

  const bmiData = source.map((h) => h.bmi);
  const bfData = source.map((h) => h.bodyFat ?? null);
  const tdeeData = source.map((h) => h.tdee);

  if (state.chart) {
    state.chart.destroy();
  }

  state.chart = new Chart(refs.trendCanvas, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "BMI",
          data: bmiData,
          borderColor: palette.primary,
          backgroundColor: colorWithAlpha(palette.primary, 0.2),
          yAxisID: "yHealth",
          tension: 0.35
        },
        {
          label: "体脂率%",
          data: bfData,
          borderColor: palette.secondary,
          backgroundColor: colorWithAlpha(palette.secondary, 0.22),
          yAxisID: "yHealth",
          tension: 0.35
        },
        {
          label: "TDEE",
          data: tdeeData,
          borderColor: palette.tertiary,
          backgroundColor: colorWithAlpha(palette.tertiary, 0.16),
          yAxisID: "yEnergy",
          tension: 0.3
        }
      ]
    },
    options: {
      responsive: true,
      interaction: {
        mode: "index",
        intersect: false
      },
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            color: chartTextColor
          }
        }
      },
      scales: {
        yHealth: {
          type: "linear",
          position: "left",
          title: { display: true, text: "BMI / 体脂%", color: chartTextColor },
          ticks: { color: chartTextColor },
          grid: { color: chartGridColor }
        },
        yEnergy: {
          type: "linear",
          position: "right",
          grid: { drawOnChartArea: false, color: chartGridColor },
          ticks: { color: chartTextColor },
          title: { display: true, text: "kcal", color: chartTextColor }
        },
        x: {
          ticks: { color: chartTextColor },
          grid: { color: chartGridColor }
        }
      }
    }
  });
}

function loadProfiles() {
  const raw = localStorage.getItem(STORAGE_KEYS.profiles);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        state.profiles = parsed;
      }
    } catch (error) {
      state.profiles = {};
    }
  }

  if (!Object.keys(state.profiles).length) {
    migrateLegacyProfile();
  }

  const active = localStorage.getItem(STORAGE_KEYS.activeProfile);
  state.activeProfileName = active && state.profiles[active] ? active : "";
}

function migrateLegacyProfile() {
  const raw = localStorage.getItem(STORAGE_KEYS.legacyProfile);
  if (!raw) {
    return;
  }

  try {
    const profile = JSON.parse(raw);
    if (!profile || typeof profile !== "object") {
      return;
    }

    const profileName = sanitizeProfileName(profile.name) || "默认档案";
    profile.name = profileName;
    state.profiles[profileName] = profile;
    state.activeProfileName = profileName;
    persistProfiles();
  } catch (error) {
    // Ignore malformed legacy data.
  }
}

function persistProfiles() {
  localStorage.setItem(STORAGE_KEYS.profiles, JSON.stringify(state.profiles));

  if (state.activeProfileName) {
    localStorage.setItem(STORAGE_KEYS.activeProfile, state.activeProfileName);
  } else {
    localStorage.removeItem(STORAGE_KEYS.activeProfile);
  }
}

function refreshProfileSelectorOptions() {
  const currentValue = refs.profileSelector.value;
  refs.profileSelector.innerHTML = "";

  const currentOption = document.createElement("option");
  currentOption.value = DEFAULT_PROFILE_OPTION;
  currentOption.textContent = "当前输入";
  refs.profileSelector.appendChild(currentOption);

  Object.keys(state.profiles)
    .sort((a, b) => a.localeCompare(b, "zh-CN"))
    .forEach((name) => {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      refs.profileSelector.appendChild(option);
    });

  if (state.activeProfileName && state.profiles[state.activeProfileName]) {
    refs.profileSelector.value = state.activeProfileName;
    return;
  }

  if (currentValue && currentValue !== DEFAULT_PROFILE_OPTION && state.profiles[currentValue]) {
    refs.profileSelector.value = currentValue;
    return;
  }

  refs.profileSelector.value = DEFAULT_PROFILE_OPTION;
}

function saveProfile() {
  const profile = collectInputData();
  const profileName = sanitizeProfileName(profile.name)
    || state.activeProfileName
    || `档案-${formatDateToken(new Date())}`;

  profile.name = profileName;
  document.getElementById("name").value = profileName;

  state.profiles[profileName] = profile;
  state.activeProfileName = profileName;

  persistProfiles();
  refreshProfileSelectorOptions();
  refreshHistoryFilterOptions();
  refs.formError.textContent = `档案“${profileName}”已保存。`;
}

function loadProfile(isAutoLoad = false) {
  const targetName = getSelectedProfileName();
  if (!targetName) {
    if (!isAutoLoad) {
      refs.formError.textContent = "请选择一个档案后再载入。";
    }
    return;
  }

  const profile = state.profiles[targetName];
  if (!profile) {
    if (!isAutoLoad) {
      refs.formError.textContent = "未找到该档案。";
    }
    return;
  }

  applyProfileToForm(profile);
  state.activeProfileName = targetName;
  persistProfiles();
  refreshProfileSelectorOptions();

  refs.historyProfileFilter.value = targetName;
  renderHistory();

  if (!isAutoLoad) {
    refs.formError.textContent = `已载入档案“${targetName}”。`;
  }
}

function deleteProfile() {
  const targetName = getSelectedProfileName();
  if (!targetName) {
    refs.formError.textContent = "请选择一个档案后再删除。";
    return;
  }

  const accepted = window.confirm(`确认删除档案“${targetName}”吗？`);
  if (!accepted) {
    return;
  }

  delete state.profiles[targetName];
  if (state.activeProfileName === targetName) {
    state.activeProfileName = "";
  }

  persistProfiles();
  refreshProfileSelectorOptions();
  refreshHistoryFilterOptions();
  renderHistory();
  refs.formError.textContent = `档案“${targetName}”已删除。`;
}

function handleProfileSelectionChange() {
  const targetName = getSelectedProfileName();
  if (!targetName) {
    state.activeProfileName = "";
    persistProfiles();
    return;
  }

  loadProfile(true);
}

function getSelectedProfileName() {
  const selected = refs.profileSelector.value;
  if (!selected || selected === DEFAULT_PROFILE_OPTION) {
    return state.activeProfileName || "";
  }
  return selected;
}

function applyProfileToForm(profile) {
  Object.entries(profile).forEach(([key, value]) => {
    const el = document.getElementById(key);
    if (el && value !== null && value !== undefined) {
      el.value = value;
    }
  });

  state.unitSystem = document.getElementById("unitSystem").value || "metric";
  updateUnitLabels();
}

function refreshHistoryFilterOptions() {
  const previousValue = refs.historyProfileFilter.value || "all";
  const profileNames = new Set();

  Object.keys(state.profiles).forEach((name) => profileNames.add(name));
  state.history.forEach((item) => {
    profileNames.add(item.profileName || "匿名");
  });

  refs.historyProfileFilter.innerHTML = "";
  const all = document.createElement("option");
  all.value = "all";
  all.textContent = "全部档案";
  refs.historyProfileFilter.appendChild(all);

  Array.from(profileNames)
    .sort((a, b) => a.localeCompare(b, "zh-CN"))
    .forEach((name) => {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      refs.historyProfileFilter.appendChild(option);
    });

  if (profileNames.has(previousValue)) {
    refs.historyProfileFilter.value = previousValue;
    return;
  }

  if (state.activeProfileName && profileNames.has(state.activeProfileName)) {
    refs.historyProfileFilter.value = state.activeProfileName;
    return;
  }

  refs.historyProfileFilter.value = "all";
}

function loadHistory() {
  const raw = localStorage.getItem(STORAGE_KEYS.history);
  if (!raw) {
    return;
  }

  try {
    const parsed = JSON.parse(raw);
    state.history = Array.isArray(parsed) ? parsed : [];
    state.history.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  } catch (error) {
    state.history = [];
  }
}

function saveHistory() {
  localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(state.history));
}

function clearHistory() {
  const accepted = window.confirm("确认清空所有历史记录吗？");
  if (!accepted) {
    return;
  }

  state.history = [];
  saveHistory();
  refreshHistoryFilterOptions();
  renderHistory();
}

async function exportPdfReport() {
  refs.formError.textContent = "";
  if (!state.latestResult) {
    refs.formError.textContent = "请先完成一次计算后再导出报告。";
    return;
  }

  if (!window.jspdf || !window.jspdf.jsPDF) {
    refs.formError.textContent = "PDF 组件未加载完成，请稍后重试。";
    return;
  }

  if (!window.html2canvas) {
    refs.formError.textContent = "图片渲染组件未加载，请稍后重试。";
    return;
  }

  try {
    const canvas = await captureReportCanvas();
    exportCanvasToPdf(canvas, `health-report-${Date.now()}.pdf`);
    refs.formError.textContent = "PDF 报告已导出（中文渲染增强）。";
  } catch (error) {
    refs.formError.textContent = "PDF 导出失败，请重试。";
  }
}

async function exportImageReport() {
  refs.formError.textContent = "";
  if (!state.latestResult) {
    refs.formError.textContent = "请先完成一次计算后再导出图片。";
    return;
  }

  if (!window.html2canvas) {
    refs.formError.textContent = "图片渲染组件未加载，请稍后重试。";
    return;
  }

  try {
    const canvas = await captureReportCanvas();
    const blob = await canvasToBlob(canvas, "image/png");
    const fileName = `health-report-${Date.now()}.png`;

    if (canUseNativeShare(blob, fileName)) {
      const file = new File([blob], fileName, { type: "image/png" });
      await navigator.share({
        title: "健康指标报告",
        text: "这是我的健康指标计算结果。",
        files: [file]
      });
      refs.formError.textContent = "已调用系统分享。";
      return;
    }

    downloadBlob(blob, fileName);
    refs.formError.textContent = "图片报告已导出。";
  } catch (error) {
    if (error && error.name === "AbortError") {
      refs.formError.textContent = "已取消分享。";
      return;
    }
    refs.formError.textContent = "图片导出失败，请重试。";
  }
}

async function captureReportCanvas() {
  if (!refs.reportArea) {
    throw new Error("missing report area");
  }

  const canvas = await window.html2canvas(refs.reportArea, {
    scale: 2,
    useCORS: true,
    backgroundColor: "#ffffff",
    logging: false,
    scrollX: 0,
    scrollY: -window.scrollY
  });

  return canvas;
}

function exportCanvasToPdf(canvas, fileName) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF("p", "mm", "a4");

  const margin = 8;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const renderWidth = pageWidth - margin * 2;
  const renderHeight = (canvas.height * renderWidth) / canvas.width;
  const pageRenderHeight = pageHeight - margin * 2;

  const imgData = canvas.toDataURL("image/png");

  let heightLeft = renderHeight;
  let position = margin;

  doc.addImage(imgData, "PNG", margin, position, renderWidth, renderHeight, undefined, "FAST");
  heightLeft -= pageRenderHeight;

  while (heightLeft > 0) {
    doc.addPage();
    position = margin - (renderHeight - heightLeft);
    doc.addImage(imgData, "PNG", margin, position, renderWidth, renderHeight, undefined, "FAST");
    heightLeft -= pageRenderHeight;
  }

  doc.save(fileName);
}

function canUseNativeShare(blob, fileName) {
  if (!navigator.share || !navigator.canShare || typeof File === "undefined") {
    return false;
  }

  try {
    const file = new File([blob], fileName, { type: "image/png" });
    return navigator.canShare({ files: [file] });
  } catch (error) {
    return false;
  }
}

function canvasToBlob(canvas, type) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("canvas toBlob failed"));
        return;
      }
      resolve(blob);
    }, type);
  });
}

function downloadBlob(blob, fileName) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);

  link.href = url;
  link.download = fileName;
  link.click();

  URL.revokeObjectURL(url);
}

function handleProfileNameInput(rawName) {
  return sanitizeProfileName(rawName);
}

function sanitizeProfileName(name) {
  return (name || "").replace(/\s+/g, " ").trim();
}

function formatDateToken(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${y}${m}${d}-${hh}${mm}`;
}

function getCssVar(name, fallback = "") {
  const cssVars = getComputedStyle(document.documentElement);
  const value = cssVars.getPropertyValue(name).trim();
  return value || fallback;
}

function getChartPalette() {
  return {
    primary: getCssVar("--chart-primary", "#0d9b84"),
    secondary: getCssVar("--chart-secondary", "#c7641a"),
    tertiary: getCssVar("--chart-tertiary", "#3454d1")
  };
}

function colorWithAlpha(color, alpha) {
  const normalized = String(color || "").trim();
  if (!normalized) {
    return `rgba(0, 0, 0, ${alpha})`;
  }

  if (normalized.startsWith("#")) {
    const hex = normalized.replace("#", "");
    const expanded = hex.length === 3
      ? hex.split("").map((part) => `${part}${part}`).join("")
      : hex;

    if (expanded.length === 6) {
      const r = parseInt(expanded.slice(0, 2), 16);
      const g = parseInt(expanded.slice(2, 4), 16);
      const b = parseInt(expanded.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }

  if (normalized.startsWith("rgb(")) {
    return normalized.replace("rgb(", "rgba(").replace(")", `, ${alpha})`);
  }

  return normalized;
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) {
    el.textContent = value;
  }
}

function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function isPositive(value) {
  return Number.isFinite(value) && value > 0;
}

function cmToIn(cm) {
  return cm / 2.54;
}

function inToCm(inch) {
  return inch * 2.54;
}

function kgToLb(kg) {
  return kg * 2.2046226218;
}

function lbToKg(lb) {
  return lb / 2.2046226218;
}

function formatPercent(value) {
  return Number.isFinite(value) ? `${value.toFixed(1)}%` : "--";
}

function formatKg(value) {
  return Number.isFinite(value) ? `${value.toFixed(1)} kg` : "--";
}
