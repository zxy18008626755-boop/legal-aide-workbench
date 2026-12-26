import type { AgentFee } from "@/shared/types";

const MANAGEMENT_FEE_RATE = 0.1875;
const TRAVEL_REIMBURSEMENT_RATE = 0.2031;
const WAGE_BASE_RATE = 0.6094;
const PERFORMANCE_RESERVE_RATE = 0.05;
const DEFAULT_TAX_RESERVE_RATE = 0.1;
const DEFAULT_SOURCE_SHARE_RATE = 0.5;
const MONTHLY_BASE_SALARY = 7900;
const ANNUAL_BASIC_DEDUCTION = 60000;
const TAX_BRACKET_20_PERCENT_START = 144000;
const RECOMMENDATION_WARNING_THRESHOLD = 180000;

export type DistributionMode = "ratio_split" | "fixed_income";

type LegacyDistributionMode =
  | "ratio_final_equal_split"
  | "ratio_custom_split"
  | "fixed_real_income_single"
  | "fixed_account_retained_single"
  | "multi_fixed_real_income"
  | "manual_retained_amount"
  | "fixed_real_income_pass_through"
  | "multi_fixed_real_income_pass_through";

export type PrepaidManagementFeePayer = "none" | "user" | "partner" | "other";

export interface FeeItemInput {
  id?: string;
  fee: number;
  fixedRealIncome: number;
  taxReserveTargetRate?: number | null;
  taxReserveRate?: number | null;
  firmTaxWithheldRate?: number | null;
  firmTaxWithheldAmount?: number | null;
  currentYearAgentFeeTotal?: number | null;
  prepaidManagementFee?: number | null;
  prepaidManagementFeePayer?: PrepaidManagementFeePayer | null;
}

export interface FeeItemCalculation {
  id: string;
  fee: number;
  managementFee: number;
  travelReimbursement: number;
  wageBase: number;
  performanceReserve: number;
  taxReserveTargetRate: number;
  taxReserveTargetRateWasDefault: boolean;
  taxReserveRate: number;
  taxReserveRateWasDefault: boolean;
  recommendedTaxReserveTargetRate: number;
  targetTaxReserve: number;
  firmTaxWithheldRate: number;
  firmTaxWithheldAmount: number | null;
  firmTaxWithheld: number;
  personalTaxReserve: number;
  taxReserve: number;
  payableWage: number;
  prepaidManagementFeeReturn: number;
  prepaidManagementFeePayer: PrepaidManagementFeePayer;
  actualCashReceived: number;
  fixedRealIncome: number;
  userCurrentCashIncome: number;
  userTaxReserveKept: number;
  userPrepaidReturnKept: number;
  prepaidReturnIncludedInTransfer: number;
  userCurrentAccountRetained: number;
  userRealIncome: number;
  realIncomeDelta: number;
}

export interface MultiFeeTotals {
  itemCount: number;
  feeTotal: number;
  fixedRealIncomeTotal: number;
  calculatedActualCashReceivedTotal: number;
  actualCashReceivedTotalOverride: number | null;
  actualCashReceivedTotal: number;
  userCurrentAccountRetainedTotal: number;
  userCurrentCashIncomeTotal: number;
  targetTaxReserveTotal: number;
  firmTaxWithheldTotal: number;
  personalTaxReserveTotal: number;
  taxReserveTotal: number;
  performanceReserveTotal: number;
  prepaidReturnTotal: number;
  userPrepaidReturnKeptTotal: number;
  prepaidReturnIncludedInTransferTotal: number;
}

export interface AgentFeeCalculation {
  mode:
    | "basic"
    | "retainedCash"
    | "fixedRealIncomePassThrough"
    | "fixedAccountRetainedSingle"
    | "multiFixedRealIncomePassThrough"
    | "manualRetainedAmount"
    | "sourceShare";
  fee: number;
  managementFee: number;
  travelReimbursement: number;
  wageBase: number;
  performanceReserve: number;
  taxReserveTargetRate: number;
  taxReserveTargetRateWasDefault: boolean;
  taxReserveRate: number;
  taxReserveRateWasDefault: boolean;
  recommendedTaxReserveTargetRate: number;
  targetTaxReserve: number;
  firmTaxWithheldRate: number;
  firmTaxWithheldAmount: number | null;
  firmTaxWithheld: number;
  personalTaxReserve: number;
  taxReserve: number;
  payableWage: number;
  prepaidManagementFeeReturn: number;
  actualCashReceived: number;
  grossJointIncome: number;
  netDistributableIncome: number;
  enableSourceShare: boolean;
  sourceShareRate: number;
  sourceFinalIncome: number | null;
  userFinalIncome: number | null;
  userCurrentCashIncome: number | null;
  sourceCashPayable: number | null;
  userTaxReserveKept: number;
  userPrepaidReturnKept: number;
  nonUserPrepaidReturnToTransfer: number;
  retainedCash: number | null;
  cashIncome: number | null;
  realIncome: number | null;
  totalPassThroughFee: number | null;
  fixedRealIncome: number | null;
  fixedAccountRetained: number | null;
  userCurrentAccountRetainedOverride: number | null;
  installmentRatio: number | null;
  currentFixedRealIncome: number | null;
  amountToTransferOut: number | null;
  availableRealIncome: number;
  feeItems: FeeItemCalculation[];
  multiTotals: MultiFeeTotals | null;
  retainedCashBreakdown: {
    cashIncome: number | null;
    taxReserve: number;
    personalTaxReserve: number;
    prepaidManagementFeeReturnKept: number;
  };
  realIncomeBreakdown: {
    cashIncome: number | null;
    performanceReserve: number;
  };
  warnings: string[];
  explanation: string[];
}

export type AgentFeeInput = Pick<
  AgentFee,
  | "fee"
  | "prepaid_management_fee"
  | "prepaid_by_user"
  | "prepaid_management_fee_payer"
  | "tax_reserve_target_rate"
  | "tax_reserve_rate"
  | "firm_tax_withheld_rate"
  | "firm_tax_withheld_amount"
  | "current_year_agent_fee_total"
  | "enable_source_share"
  | "source_share_rate"
  | "desired_retained_cash"
  | "desired_real_income"
  | "total_pass_through_fee"
  | "fixed_real_income"
  | "fixed_account_retained"
  | "distribution_mode"
  | "fee_items_json"
  | "actual_cash_received_total_override"
  | "user_current_account_retained_override"
>;

export function calculateAgentFee(input: Partial<AgentFeeInput>): AgentFeeCalculation {
  const feeItems = parseFeeItems(input.fee_items_json);
  const distributionMode = resolveDistributionMode(input, feeItems.length > 0);
  if (distributionMode === "fixed_income") {
    return calculateMultiFixedRealIncomePassThrough(
      input,
      feeItems.length > 0 ? feeItems : buildSingleFixedIncomeItem(input),
    );
  }
  const fee = asAmount(input.fee);
  const prepaidManagementFeeReturn = asAmount(input.prepaid_management_fee);
  const prepaidManagementFeePayer = resolveSinglePrepaidPayer(input, prepaidManagementFeeReturn);
  const enableSourceShare = distributionMode === "ratio_split" || !!input.enable_source_share;
  const sourceShareRate =
    input.source_share_rate === null || input.source_share_rate === undefined
      ? DEFAULT_SOURCE_SHARE_RATE
      : normalizeRate(input.source_share_rate);

  const managementFee = fee * MANAGEMENT_FEE_RATE;
  const travelReimbursement = fee * TRAVEL_REIMBURSEMENT_RATE;
  const wageBase = fee * WAGE_BASE_RATE;
  const performanceReserve = wageBase * PERFORMANCE_RESERVE_RATE;
  const tax = calculateTaxReserve({
    wageBase,
    targetRate: input.tax_reserve_target_rate,
    legacyRate: input.tax_reserve_rate,
    firmTaxWithheldRate: input.firm_tax_withheld_rate,
    firmTaxWithheldAmount: input.firm_tax_withheld_amount,
    currentYearAgentFeeTotal: input.current_year_agent_fee_total,
  });
  const taxReserveTargetRate = tax.targetRate;
  const taxReserveTargetRateWasDefault = tax.targetRateWasDefault;
  const taxReserveRate = taxReserveTargetRate;
  const taxReserveRateWasDefault = taxReserveTargetRateWasDefault;
  const recommendedTaxReserveTargetRate = tax.recommendedTargetRate;
  const targetTaxReserve = tax.targetTaxReserve;
  const firmTaxWithheldRate = tax.firmTaxWithheldRate;
  const firmTaxWithheldAmount = tax.firmTaxWithheldAmount;
  const firmTaxWithheld = tax.firmTaxWithheld;
  const personalTaxReserve = tax.personalTaxReserve;
  const taxReserve = targetTaxReserve;
  const payableWage = wageBase - performanceReserve - firmTaxWithheld;
  const actualCashReceived = travelReimbursement + payableWage + prepaidManagementFeeReturn;
  const grossJointIncome = fee - managementFee;
  const netDistributableIncome = grossJointIncome - targetTaxReserve;
  const userTaxReserveKept = personalTaxReserve;
  const userPrepaidReturnKept =
    prepaidManagementFeePayer === "user" ? prepaidManagementFeeReturn : 0;
  const nonUserPrepaidReturnToTransfer =
    prepaidManagementFeePayer === "partner" || prepaidManagementFeePayer === "other"
      ? prepaidManagementFeeReturn
      : 0;
  const availableRealIncome = netDistributableIncome;

  const legacyDesiredRealIncome = optionalAmount(input.desired_real_income);
  const totalPassThroughFee = optionalAmount(input.total_pass_through_fee);
  const fixedRealIncome = optionalAmount(input.fixed_real_income);
  const installmentRatio =
    fixedRealIncome !== null &&
    (input.distribution_mode as string | null) === "fixed_real_income_pass_through" &&
    totalPassThroughFee !== null &&
    totalPassThroughFee > 0
      ? fee / totalPassThroughFee
      : fixedRealIncome !== null
        ? 1
        : null;
  const currentFixedRealIncome =
    fixedRealIncome !== null && installmentRatio !== null
      ? fixedRealIncome * installmentRatio
      : legacyDesiredRealIncome;
  const fixedAccountRetained =
    optionalAmount(input.fixed_account_retained) ?? optionalAmount(input.desired_retained_cash);
  const desiredRetainedCash = optionalAmount(input.desired_retained_cash);
  let mode: AgentFeeCalculation["mode"] = "basic";
  let retainedCash: number | null = null;
  let cashIncome: number | null = null;
  let realIncome: number | null = null;
  let amountToTransferOut: number | null = null;
  let sourceFinalIncome: number | null = null;
  let userFinalIncome: number | null = null;
  let userCurrentCashIncome: number | null = null;
  let sourceCashPayable: number | null = null;

  if (enableSourceShare) {
    mode = "sourceShare";
    sourceFinalIncome = netDistributableIncome * sourceShareRate;
    userFinalIncome = netDistributableIncome * (1 - sourceShareRate);
    userCurrentCashIncome = userFinalIncome - performanceReserve;
    sourceCashPayable = sourceFinalIncome;
    retainedCash = userCurrentCashIncome + userTaxReserveKept + userPrepaidReturnKept;
    cashIncome = userCurrentCashIncome;
    realIncome = userFinalIncome;
    amountToTransferOut = sourceCashPayable + nonUserPrepaidReturnToTransfer;
  } else if (distributionMode === "fixed_real_income_single" && currentFixedRealIncome !== null) {
    mode = "fixedRealIncomePassThrough";
    realIncome = currentFixedRealIncome;
    cashIncome = currentFixedRealIncome - performanceReserve;
    retainedCash = cashIncome + userTaxReserveKept + userPrepaidReturnKept;
    amountToTransferOut = actualCashReceived - retainedCash;
  } else if (
    distributionMode === "fixed_account_retained_single" &&
    fixedAccountRetained !== null
  ) {
    mode = "fixedAccountRetainedSingle";
    retainedCash = fixedAccountRetained;
    cashIncome = retainedCash - userTaxReserveKept - userPrepaidReturnKept;
    realIncome = cashIncome + performanceReserve;
    amountToTransferOut = actualCashReceived - retainedCash;
  } else if (desiredRetainedCash !== null) {
    mode = "retainedCash";
    retainedCash = desiredRetainedCash;
    cashIncome = retainedCash - userTaxReserveKept - userPrepaidReturnKept;
    realIncome = cashIncome + performanceReserve;
    amountToTransferOut = actualCashReceived - retainedCash;
  }

  const warnings: string[] = [];
  if (taxReserveRateWasDefault) {
    warnings.push("用户未指定目标个税预留比例，本次使用系统推荐比例测算。");
  }
  if (taxReserveRate > 0 && taxReserveRate <= 0.05) {
    warnings.push(
      "本次按 5% 个税预留测算，该比例较低，如后续代理费继续增加，建议结合全年收入重新评估。",
    );
  }
  if (taxReserveRate >= 0.15) {
    warnings.push(
      "本次按较高个税预留比例测算，结果更保守。个税预留增加会提高账户应留下金额，并减少本次应转出金额，但不代表真实收益增加。",
    );
  }
  warnings.push(...buildTaxReserveWarnings(taxReserveTargetRate, recommendedTaxReserveTargetRate));
  warnings.push(buildTaxReserveNotice(targetTaxReserve, firmTaxWithheld, personalTaxReserve));
  if (enableSourceShare) {
    warnings.push(
      `本单启用案源/合作方分成，合作方最终收益比例为 ${(sourceShareRate * 100).toFixed(2)}%。绩效预留未来归朱潇宇律师，因此已从朱潇宇律师当前现金收益中扣减。`,
    );
  }
  if (mode === "fixedAccountRetainedSingle") {
    warnings.push(
      "本单按固定账户留存模式测算，不使用合作方分成比例，系统根据实际现金到账扣除本人账户留存后倒推应转出金额。",
    );
  }
  if (mode === "fixedRealIncomePassThrough" && installmentRatio !== null) {
    warnings.push(
      `本单按走账固定留费模式测算，本次进账占比为 ${(installmentRatio * 100).toFixed(2)}%，本次对应固定真实收益为 ${formatMoney(currentFixedRealIncome)}。`,
    );
  }
  if (mode === "basic") {
    warnings.push(
      "请启用案源/合作方分成，或补充你希望账上留下多少钱、希望本单真实收益是多少，才能确定最终应转出金额。",
    );
  }
  if (cashIncome !== null && cashIncome < 0) {
    warnings.push(
      "当前朱潇宇律师当前现金收益为负数。请重新确认合作方分成比例、个税预留比例或管理费返还归属。",
    );
  }
  if (amountToTransferOut !== null && amountToTransferOut < 0) {
    warnings.push("当前设定下应转出金额为负数，请重新确认输入。");
  }

  const explanation = [
    "目标个税预留是风险测算口径；所里已预扣税款会减少应补发工资；个人账户补充预留只补足目标缺口，不重复预留。",
    "绩效预留虽然暂未现金发放，但未来归朱潇宇律师所有，属于朱潇宇律师本次最终收益的一部分。",
    "启用案源/合作方分成时，本功能按最终收益口径分配：合作方最终收益与朱潇宇律师最终收益按约定比例计算。",
    "因绩效预留未来归朱潇宇律师，当前现金分配时会从朱潇宇律师当前现金收益中扣减绩效预留，以保持最终收益口径一致。",
  ];

  return {
    mode,
    fee,
    managementFee,
    travelReimbursement,
    wageBase,
    performanceReserve,
    taxReserveTargetRate,
    taxReserveTargetRateWasDefault,
    taxReserveRate,
    taxReserveRateWasDefault,
    recommendedTaxReserveTargetRate,
    targetTaxReserve,
    firmTaxWithheldRate,
    firmTaxWithheldAmount,
    firmTaxWithheld,
    personalTaxReserve,
    taxReserve,
    payableWage,
    prepaidManagementFeeReturn,
    actualCashReceived,
    grossJointIncome,
    netDistributableIncome,
    enableSourceShare,
    sourceShareRate,
    sourceFinalIncome,
    userFinalIncome,
    userCurrentCashIncome,
    sourceCashPayable,
    userTaxReserveKept,
    userPrepaidReturnKept,
    nonUserPrepaidReturnToTransfer,
    retainedCash,
    cashIncome,
    realIncome,
    totalPassThroughFee,
    fixedRealIncome,
    fixedAccountRetained,
    userCurrentAccountRetainedOverride: null,
    installmentRatio,
    currentFixedRealIncome,
    amountToTransferOut,
    availableRealIncome,
    feeItems: [],
    multiTotals: null,
    retainedCashBreakdown: {
      cashIncome,
      taxReserve: userTaxReserveKept,
      personalTaxReserve,
      prepaidManagementFeeReturnKept: userPrepaidReturnKept,
    },
    realIncomeBreakdown: {
      cashIncome,
      performanceReserve,
    },
    warnings,
    explanation,
  };
}

function calculateManualRetainedAmount(input: Partial<AgentFeeInput>): AgentFeeCalculation {
  const actualCashReceivedTotal = asAmount(input.actual_cash_received_total_override);
  const userCurrentAccountRetained = asAmount(input.user_current_account_retained_override);
  const amountToTransferOut = actualCashReceivedTotal - userCurrentAccountRetained;
  const warnings = [
    "本模式为手动账户留存模式。系统不按比例分成，也不判断固定真实收益，仅根据实际到账金额扣除本人账户留存金额后，倒推应转出金额。",
  ];

  if (amountToTransferOut < 0) {
    warnings.push("当前设定下应转出金额为负数，请重新确认实际到账金额和本人账户留存金额。");
  }

  return {
    mode: "manualRetainedAmount",
    fee: 0,
    managementFee: 0,
    travelReimbursement: 0,
    wageBase: 0,
    performanceReserve: 0,
    taxReserveTargetRate: DEFAULT_TAX_RESERVE_RATE,
    taxReserveTargetRateWasDefault: true,
    taxReserveRate: DEFAULT_TAX_RESERVE_RATE,
    taxReserveRateWasDefault: true,
    recommendedTaxReserveTargetRate: DEFAULT_TAX_RESERVE_RATE,
    targetTaxReserve: 0,
    firmTaxWithheldRate: 0,
    firmTaxWithheldAmount: null,
    firmTaxWithheld: 0,
    personalTaxReserve: 0,
    taxReserve: 0,
    payableWage: 0,
    prepaidManagementFeeReturn: 0,
    actualCashReceived: actualCashReceivedTotal,
    grossJointIncome: 0,
    netDistributableIncome: 0,
    enableSourceShare: false,
    sourceShareRate: DEFAULT_SOURCE_SHARE_RATE,
    sourceFinalIncome: null,
    userFinalIncome: null,
    userCurrentCashIncome: null,
    sourceCashPayable: null,
    userTaxReserveKept: 0,
    userPrepaidReturnKept: 0,
    nonUserPrepaidReturnToTransfer: 0,
    retainedCash: userCurrentAccountRetained,
    cashIncome: null,
    realIncome: null,
    totalPassThroughFee: null,
    fixedRealIncome: null,
    fixedAccountRetained: null,
    userCurrentAccountRetainedOverride: userCurrentAccountRetained,
    installmentRatio: null,
    currentFixedRealIncome: null,
    amountToTransferOut,
    availableRealIncome: 0,
    feeItems: [],
    multiTotals: null,
    retainedCashBreakdown: {
      cashIncome: null,
      taxReserve: 0,
      personalTaxReserve: 0,
      prepaidManagementFeeReturnKept: 0,
    },
    realIncomeBreakdown: {
      cashIncome: null,
      performanceReserve: 0,
    },
    warnings,
    explanation: [
      "手动账户留存模式只做现金流倒推：实际到账总额 - 本人账户实际留存 = 应转出金额。",
      "该模式不需要合作方分成比例，也不计算固定真实收益。",
    ],
  };
}

function calculateMultiFixedRealIncomePassThrough(
  input: Partial<AgentFeeInput>,
  feeItems: FeeItemInput[],
): AgentFeeCalculation {
  const items = feeItems.map(calculateFeeItem);
  const totals = items.reduce(
    (sum, item) => {
      sum.feeTotal += item.fee;
      sum.fixedRealIncomeTotal += item.fixedRealIncome;
      sum.calculatedActualCashReceivedTotal += item.actualCashReceived;
      sum.userCurrentAccountRetainedTotal += item.userCurrentAccountRetained;
      sum.userCurrentCashIncomeTotal += item.userCurrentCashIncome;
      sum.targetTaxReserveTotal += item.targetTaxReserve;
      sum.firmTaxWithheldTotal += item.firmTaxWithheld;
      sum.personalTaxReserveTotal += item.personalTaxReserve;
      sum.taxReserveTotal += item.taxReserve;
      sum.performanceReserveTotal += item.performanceReserve;
      sum.prepaidReturnTotal += item.prepaidManagementFeeReturn;
      sum.userPrepaidReturnKeptTotal += item.userPrepaidReturnKept;
      sum.prepaidReturnIncludedInTransferTotal += item.prepaidReturnIncludedInTransfer;
      return sum;
    },
    {
      itemCount: items.length,
      feeTotal: 0,
      fixedRealIncomeTotal: 0,
      calculatedActualCashReceivedTotal: 0,
      actualCashReceivedTotalOverride: optionalAmount(input.actual_cash_received_total_override),
      actualCashReceivedTotal: 0,
      userCurrentAccountRetainedTotal: 0,
      userCurrentCashIncomeTotal: 0,
      targetTaxReserveTotal: 0,
      firmTaxWithheldTotal: 0,
      personalTaxReserveTotal: 0,
      taxReserveTotal: 0,
      performanceReserveTotal: 0,
      prepaidReturnTotal: 0,
      userPrepaidReturnKeptTotal: 0,
      prepaidReturnIncludedInTransferTotal: 0,
    },
  );
  totals.actualCashReceivedTotal =
    totals.actualCashReceivedTotalOverride ?? totals.calculatedActualCashReceivedTotal;

  const managementFee = sumBy(items, "managementFee");
  const travelReimbursement = sumBy(items, "travelReimbursement");
  const wageBase = sumBy(items, "wageBase");
  const payableWage = sumBy(items, "payableWage");
  const amountToTransferOut =
    totals.actualCashReceivedTotal - totals.userCurrentAccountRetainedTotal;
  const warnings = buildMultiWarnings(items, totals, amountToTransferOut);

  return {
    mode: "multiFixedRealIncomePassThrough",
    fee: totals.feeTotal,
    managementFee,
    travelReimbursement,
    wageBase,
    performanceReserve: totals.performanceReserveTotal,
    taxReserveTargetRate: 0,
    taxReserveTargetRateWasDefault: items.some((item) => item.taxReserveTargetRateWasDefault),
    taxReserveRate: 0,
    taxReserveRateWasDefault: items.some((item) => item.taxReserveRateWasDefault),
    recommendedTaxReserveTargetRate: 0,
    targetTaxReserve: totals.targetTaxReserveTotal,
    firmTaxWithheldRate: 0,
    firmTaxWithheldAmount: null,
    firmTaxWithheld: totals.firmTaxWithheldTotal,
    personalTaxReserve: totals.personalTaxReserveTotal,
    taxReserve: totals.taxReserveTotal,
    payableWage,
    prepaidManagementFeeReturn: totals.prepaidReturnTotal,
    actualCashReceived: totals.actualCashReceivedTotal,
    grossJointIncome: totals.feeTotal - managementFee,
    netDistributableIncome: totals.feeTotal - managementFee - totals.targetTaxReserveTotal,
    enableSourceShare: false,
    sourceShareRate: DEFAULT_SOURCE_SHARE_RATE,
    sourceFinalIncome: null,
    userFinalIncome: totals.fixedRealIncomeTotal,
    userCurrentCashIncome: totals.userCurrentCashIncomeTotal,
    sourceCashPayable: null,
    userTaxReserveKept: totals.personalTaxReserveTotal,
    userPrepaidReturnKept: totals.userPrepaidReturnKeptTotal,
    nonUserPrepaidReturnToTransfer: totals.prepaidReturnIncludedInTransferTotal,
    retainedCash: totals.userCurrentAccountRetainedTotal,
    cashIncome: totals.userCurrentCashIncomeTotal,
    realIncome: totals.fixedRealIncomeTotal,
    totalPassThroughFee: null,
    fixedRealIncome: totals.fixedRealIncomeTotal,
    fixedAccountRetained: null,
    userCurrentAccountRetainedOverride: null,
    installmentRatio: null,
    currentFixedRealIncome: null,
    amountToTransferOut,
    availableRealIncome: totals.fixedRealIncomeTotal,
    feeItems: items,
    multiTotals: totals,
    retainedCashBreakdown: {
      cashIncome: totals.userCurrentCashIncomeTotal,
      taxReserve: totals.personalTaxReserveTotal,
      personalTaxReserve: totals.personalTaxReserveTotal,
      prepaidManagementFeeReturnKept: totals.userPrepaidReturnKeptTotal,
    },
    realIncomeBreakdown: {
      cashIncome: totals.userCurrentCashIncomeTotal,
      performanceReserve: totals.performanceReserveTotal,
    },
    warnings,
    explanation: [
      "本模式为固定收益模式；每笔代理费分别计算，不先合并。",
      "目标个税预留逐笔计算；所里已预扣税款减少应补发工资；个人账户只补留目标缺口。",
      "绩效预留当前扣在律所，未来归朱潇宇律师，计入真实收益。",
      "预交管理费返还不是收益，谁预交返还归谁。",
      "应转出金额是倒推结果，即实际到账总额扣除本人账户应留后的剩余金额。",
    ],
  };
}

function calculateFeeItem(item: FeeItemInput, index: number): FeeItemCalculation {
  const fee = asAmount(item.fee);
  const fixedRealIncome = asAmount(item.fixedRealIncome);
  const prepaidManagementFeeReturn = asAmount(item.prepaidManagementFee);
  const prepaidManagementFeePayer = normalizePrepaidPayer(item.prepaidManagementFeePayer);

  const managementFee = fee * MANAGEMENT_FEE_RATE;
  const travelReimbursement = fee * TRAVEL_REIMBURSEMENT_RATE;
  const wageBase = fee * WAGE_BASE_RATE;
  const performanceReserve = wageBase * PERFORMANCE_RESERVE_RATE;
  const tax = calculateTaxReserve({
    wageBase,
    targetRate: item.taxReserveTargetRate,
    legacyRate: item.taxReserveRate,
    firmTaxWithheldRate: item.firmTaxWithheldRate,
    firmTaxWithheldAmount: item.firmTaxWithheldAmount,
    currentYearAgentFeeTotal: item.currentYearAgentFeeTotal,
  });
  const taxReserveTargetRate = tax.targetRate;
  const taxReserveTargetRateWasDefault = tax.targetRateWasDefault;
  const taxReserveRate = taxReserveTargetRate;
  const taxReserveRateWasDefault = taxReserveTargetRateWasDefault;
  const recommendedTaxReserveTargetRate = tax.recommendedTargetRate;
  const targetTaxReserve = tax.targetTaxReserve;
  const firmTaxWithheldRate = tax.firmTaxWithheldRate;
  const firmTaxWithheldAmount = tax.firmTaxWithheldAmount;
  const firmTaxWithheld = tax.firmTaxWithheld;
  const personalTaxReserve = tax.personalTaxReserve;
  const taxReserve = targetTaxReserve;
  const payableWage = wageBase - performanceReserve - firmTaxWithheld;
  const actualCashReceived = travelReimbursement + payableWage + prepaidManagementFeeReturn;
  const userCurrentCashIncome = fixedRealIncome - performanceReserve;
  const userTaxReserveKept = personalTaxReserve;

  let userPrepaidReturnKept = 0;
  let prepaidReturnIncludedInTransfer = 0;
  if (prepaidManagementFeePayer === "user") {
    userPrepaidReturnKept = prepaidManagementFeeReturn;
  } else if (prepaidManagementFeePayer === "partner" || prepaidManagementFeePayer === "other") {
    prepaidReturnIncludedInTransfer = prepaidManagementFeeReturn;
  }

  const userCurrentAccountRetained =
    userCurrentCashIncome + userTaxReserveKept + userPrepaidReturnKept;
  const userRealIncome = userCurrentCashIncome + performanceReserve;

  return {
    id: item.id?.trim() || `第 ${index + 1} 笔`,
    fee,
    managementFee,
    travelReimbursement,
    wageBase,
    performanceReserve,
    taxReserveTargetRate,
    taxReserveTargetRateWasDefault,
    taxReserveRate,
    taxReserveRateWasDefault,
    recommendedTaxReserveTargetRate,
    targetTaxReserve,
    firmTaxWithheldRate,
    firmTaxWithheldAmount,
    firmTaxWithheld,
    personalTaxReserve,
    taxReserve,
    payableWage,
    prepaidManagementFeeReturn,
    prepaidManagementFeePayer,
    actualCashReceived,
    fixedRealIncome,
    userCurrentCashIncome,
    userTaxReserveKept,
    userPrepaidReturnKept,
    prepaidReturnIncludedInTransfer,
    userCurrentAccountRetained,
    userRealIncome,
    realIncomeDelta: userRealIncome - fixedRealIncome,
  };
}

function buildSingleFixedIncomeItem(input: Partial<AgentFeeInput>): FeeItemInput[] {
  return [
    {
      id: "第 1 笔",
      fee: asAmount(input.fee),
      fixedRealIncome:
        optionalAmount(input.fixed_real_income) ?? optionalAmount(input.desired_real_income) ?? 0,
      taxReserveTargetRate: input.tax_reserve_target_rate,
      taxReserveRate: input.tax_reserve_rate,
      firmTaxWithheldRate: input.firm_tax_withheld_rate,
      firmTaxWithheldAmount: input.firm_tax_withheld_amount,
      currentYearAgentFeeTotal: input.current_year_agent_fee_total,
      prepaidManagementFee: input.prepaid_management_fee,
      prepaidManagementFeePayer: resolveSinglePrepaidPayer(
        input,
        asAmount(input.prepaid_management_fee),
      ),
    },
  ];
}

function buildMultiWarnings(
  items: FeeItemCalculation[],
  totals: MultiFeeTotals,
  amountToTransferOut: number,
) {
  const warnings: string[] = [
    "本模式为固定收益模式；系统逐笔计算后汇总，不会先合并代理费再统一计算。",
  ];

  if (items.some((item) => item.taxReserveRateWasDefault)) {
    warnings.push("部分明细未指定目标个税预留比例，本次使用系统推荐比例测算。");
  }
  if (items.some((item) => item.taxReserveRate > 0 && item.taxReserveRate <= 0.05)) {
    warnings.push(
      "存在按 5% 个税预留测算的明细，该比例较低，如后续代理费继续增加，建议结合全年收入重新评估。",
    );
  }
  if (items.some((item) => item.taxReserveRate >= 0.15)) {
    warnings.push(
      "存在按较高个税预留比例测算的明细，结果更保守。个税预留增加会提高账户应留下金额，并减少本次应转出金额，但不代表真实收益增加。",
    );
  }
  for (const item of items) {
    warnings.push(
      ...buildTaxReserveWarnings(
        item.taxReserveTargetRate,
        item.recommendedTaxReserveTargetRate,
        item.id,
      ),
    );
    warnings.push(
      `${item.id}：${buildTaxReserveNotice(
        item.targetTaxReserve,
        item.firmTaxWithheld,
        item.personalTaxReserve,
      )}`,
    );
  }
  if (totals.actualCashReceivedTotalOverride !== null) {
    const delta = totals.actualCashReceivedTotalOverride - totals.calculatedActualCashReceivedTotal;
    warnings.push(
      `已填写实际到账总额覆盖值 ${formatMoney(totals.actualCashReceivedTotalOverride)}，与系统测算实际到账合计相差 ${formatMoney(delta)}，最终应转出金额以覆盖值倒推。`,
    );
  }
  if (items.some((item) => Math.abs(item.realIncomeDelta) > 0.01)) {
    warnings.push("存在真实收益校验差异超过 0.01 元的明细，请检查固定真实收益和绩效预留。");
  }
  if (amountToTransferOut < 0) {
    warnings.push("当前设定下应转出金额为负数，请重新确认输入。");
  }

  return warnings;
}

function buildTaxReserveWarnings(targetRate: number, recommendedRate: number, prefix?: string) {
  const warnings: string[] = [];
  const label = prefix ? `${prefix}：` : "";
  if (targetRate + 0.000001 < recommendedRate) {
    warnings.push(
      `${label}本次选择的目标个税预留比例低于系统推荐值，可能导致年度汇算时补税风险增加。`,
    );
  }
  if (targetRate > recommendedRate + 0.000001) {
    warnings.push(
      `${label}本次选择的目标个税预留比例高于系统推荐值，测算结果更保守，会增加账户留存金额、减少本次应转出金额，但不代表真实收益增加。`,
    );
  }
  return warnings;
}

function buildTaxReserveNotice(
  targetTaxReserve: number,
  firmTaxWithheld: number,
  personalTaxReserve: number,
) {
  if (firmTaxWithheld <= 0) {
    return "本次所里未预扣税款，个人账户补充预留等于目标个税预留金额。";
  }
  if (personalTaxReserve <= 0) {
    return "所里已预扣税款已覆盖本次目标个税预留，个人账户无需再补留个税。";
  }
  return `本次目标个税预留为 ${formatMoney(targetTaxReserve)}，所里已预扣 ${formatMoney(
    firmTaxWithheld,
  )}，因此个人账户仅需补充预留 ${formatMoney(personalTaxReserve)}。`;
}

export function formatMoney(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "-";
  return `￥${value.toFixed(2)}`;
}

function asAmount(value: unknown) {
  const next = Number(value ?? 0);
  return Number.isFinite(next) ? next : 0;
}

function optionalAmount(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const next = Number(value);
  return Number.isFinite(next) ? next : null;
}

function normalizeRate(value: unknown) {
  const next = asAmount(value);
  if (next > 1) return next / 100;
  if (next < 0) return 0;
  return next;
}

function calculateTaxReserve({
  wageBase,
  targetRate,
  legacyRate,
  firmTaxWithheldRate,
  firmTaxWithheldAmount,
  currentYearAgentFeeTotal,
}: {
  wageBase: number;
  targetRate: unknown;
  legacyRate: unknown;
  firmTaxWithheldRate: unknown;
  firmTaxWithheldAmount: unknown;
  currentYearAgentFeeTotal: unknown;
}) {
  const recommendedTargetRate = recommendTaxReserveTargetRate(currentYearAgentFeeTotal);
  const rawTargetRate = targetRate ?? legacyRate;
  const targetRateWasDefault =
    rawTargetRate === null || rawTargetRate === undefined || rawTargetRate === "";
  const normalizedTargetRate = targetRateWasDefault
    ? recommendedTargetRate
    : normalizeRate(rawTargetRate);
  const normalizedFirmRate =
    firmTaxWithheldRate === null || firmTaxWithheldRate === undefined || firmTaxWithheldRate === ""
      ? 0
      : normalizeRate(firmTaxWithheldRate);
  const normalizedFirmAmount = optionalAmount(firmTaxWithheldAmount);
  const targetTaxReserve = wageBase * normalizedTargetRate;
  const firmTaxWithheld = normalizedFirmAmount ?? wageBase * normalizedFirmRate;
  const personalTaxReserve = Math.max(targetTaxReserve - firmTaxWithheld, 0);

  return {
    targetRate: normalizedTargetRate,
    targetRateWasDefault,
    recommendedTargetRate,
    targetTaxReserve,
    firmTaxWithheldRate: normalizedFirmRate,
    firmTaxWithheldAmount: normalizedFirmAmount,
    firmTaxWithheld,
    personalTaxReserve,
  };
}

export function recommendTaxReserveTargetRate(currentYearAgentFeeTotal: unknown) {
  const total = optionalAmount(currentYearAgentFeeTotal);
  if (total === null) return DEFAULT_TAX_RESERVE_RATE;
  if (total >= 250000) return 0.2;
  if (total >= 150000) return 0.15;
  return DEFAULT_TAX_RESERVE_RATE;
}

export function getTaxReserveRecommendationContext(currentYearAgentFeeTotal: unknown) {
  const total = optionalAmount(currentYearAgentFeeTotal);
  const fixedSalaryTaxableIncome = MONTHLY_BASE_SALARY * 12 - ANNUAL_BASIC_DEDUCTION;
  const thresholdTo20PercentAgentFee =
    (TAX_BRACKET_20_PERCENT_START - fixedSalaryTaxableIncome) / WAGE_BASE_RATE;
  const distanceToWarningThreshold =
    total === null ? null : Math.max(RECOMMENDATION_WARNING_THRESHOLD - total, 0);

  return {
    monthlyBaseSalary: MONTHLY_BASE_SALARY,
    fixedSalaryTaxableIncome,
    thresholdTo20PercentAgentFee,
    warningThreshold: RECOMMENDATION_WARNING_THRESHOLD,
    currentYearAgentFeeTotal: total,
    distanceToWarningThreshold,
    recommendedRate: recommendTaxReserveTargetRate(currentYearAgentFeeTotal),
  };
}

function parseFeeItems(value: unknown): FeeItemInput[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(normalizeFeeItem).filter(Boolean) as FeeItemInput[];
  if (typeof value !== "string") return [];

  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeFeeItem).filter(Boolean) as FeeItemInput[];
  } catch {
    return [];
  }
}

function normalizeFeeItem(value: unknown): FeeItemInput | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  return {
    id: typeof row.id === "string" ? row.id : "",
    fee: asAmount(row.fee),
    fixedRealIncome: asAmount(row.fixedRealIncome),
    taxReserveTargetRate:
      row.taxReserveTargetRate === null || row.taxReserveTargetRate === undefined
        ? null
        : normalizeRate(row.taxReserveTargetRate),
    taxReserveRate:
      row.taxReserveRate === null || row.taxReserveRate === undefined
        ? null
        : normalizeRate(row.taxReserveRate),
    firmTaxWithheldRate:
      row.firmTaxWithheldRate === null || row.firmTaxWithheldRate === undefined
        ? null
        : normalizeRate(row.firmTaxWithheldRate),
    firmTaxWithheldAmount:
      row.firmTaxWithheldAmount === null || row.firmTaxWithheldAmount === undefined
        ? null
        : asAmount(row.firmTaxWithheldAmount),
    currentYearAgentFeeTotal:
      row.currentYearAgentFeeTotal === null || row.currentYearAgentFeeTotal === undefined
        ? null
        : asAmount(row.currentYearAgentFeeTotal),
    prepaidManagementFee:
      row.prepaidManagementFee === null || row.prepaidManagementFee === undefined
        ? null
        : asAmount(row.prepaidManagementFee),
    prepaidManagementFeePayer: normalizePrepaidPayer(row.prepaidManagementFeePayer),
  };
}

function normalizePrepaidPayer(value: unknown): PrepaidManagementFeePayer {
  return value === "user" || value === "partner" || value === "other" ? value : "none";
}

function resolveSinglePrepaidPayer(
  input: Partial<AgentFeeInput>,
  prepaidManagementFeeReturn: number,
): PrepaidManagementFeePayer {
  const payer = normalizePrepaidPayer(input.prepaid_management_fee_payer);
  if (payer !== "none") return payer;
  if (prepaidManagementFeeReturn <= 0) return "none";
  return input.prepaid_by_user ? "user" : "partner";
}

function resolveDistributionMode(
  input: Partial<AgentFeeInput>,
  hasFeeItems: boolean,
): DistributionMode {
  const rawMode = input.distribution_mode as DistributionMode | LegacyDistributionMode | null;
  if (rawMode === "ratio_final_equal_split" || rawMode === "ratio_custom_split") {
    return "ratio_split";
  }
  if (
    rawMode === "fixed_income" ||
    rawMode === "multi_fixed_real_income" ||
    rawMode === "multi_fixed_real_income_pass_through" ||
    rawMode === "fixed_real_income_single" ||
    rawMode === "fixed_real_income_pass_through"
  ) {
    return "fixed_income";
  }
  if (isDistributionMode(rawMode)) return rawMode;
  if (hasFeeItems) return "fixed_income";
  if (input.enable_source_share) {
    return "ratio_split";
  }
  if (input.fixed_real_income !== null && input.fixed_real_income !== undefined) {
    return "fixed_income";
  }
  return "fixed_income";
}

function isDistributionMode(value: unknown): value is DistributionMode {
  return value === "ratio_split" || value === "fixed_income";
}

function sumBy(items: FeeItemCalculation[], key: keyof FeeItemCalculation) {
  return items.reduce((sum, item) => {
    const value = item[key];
    return typeof value === "number" ? sum + value : sum;
  }, 0);
}
