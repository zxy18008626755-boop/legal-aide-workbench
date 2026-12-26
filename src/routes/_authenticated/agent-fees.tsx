import { createFileRoute } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { BooleanSwitch, MutedDash, YesNoPill } from "@/components/resource-form-controls";
import { Field, MatterSelect, ResourcePage } from "@/components/resource-page";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { todayStr, useList, type AgentFee } from "@/lib/db";
import {
  calculateAgentFee,
  formatMoney,
  getTaxReserveRecommendationContext,
  type DistributionMode,
  type FeeItemInput,
  type PrepaidManagementFeePayer,
} from "@/renderer/services/agent-fee-calculator";

export const Route = createFileRoute("/_authenticated/agent-fees")({
  component: AgentFeesPage,
});

const DISTRIBUTION_MODE_OPTIONS: Array<{ value: DistributionMode; label: string }> = [
  { value: "ratio_split", label: "比例分成模式" },
  { value: "fixed_income", label: "固定收益模式" },
];

function AgentFeesPage() {
  const matters = useList("matters").data ?? [];
  const matterName = (id: string | null) => matters.find((matter) => matter.id === id)?.name ?? "-";

  return (
    <ResourcePage
      table="agent_fees"
      title="代理费"
      description="统计每笔代理费领取、账上留存、真实收益和应转出金额，计算口径来自《代理费领取 / 转出测算 Skill》。"
      newLabel="新增代理费"
      searchPlaceholder="搜索代理费事项、项目 / 案件、备注"
      searchKeys={["title", "note"]}
      summary={(rows) => <AgentFeeSummary rows={rows} />}
      filters={[
        {
          key: "mode",
          placeholder: "测算方式",
          options: ["全部", "只做基础测算", "比例分成模式", "固定收益模式"],
          match: (row, value) => {
            const mode = calculateAgentFee(row).mode;
            if (value === "只做基础测算") return mode === "basic";
            if (value === "比例分成模式") return mode === "sourceShare";
            if (value === "固定收益模式") return mode === "multiFixedRealIncomePassThrough";
            return mode === "fixedRealIncomePassThrough";
          },
        },
        {
          key: "finance_applied",
          placeholder: "财务申请",
          options: ["全部", "已申请领款", "未申请领款"],
          match: (row, value) =>
            value === "已申请领款" ? row.finance_applied : !row.finance_applied,
        },
        {
          key: "payment_received",
          placeholder: "到账确认",
          options: ["全部", "已到账", "未到账"],
          match: (row, value) =>
            value === "已到账" ? row.payment_received : !row.payment_received,
        },
      ]}
      columns={[
        {
          header: "日期",
          focus: { width: "10%" },
          sortValue: (row) => row.fee_date,
          render: (row) => row.fee_date,
        },
        {
          header: "所属项目 / 案件",
          className: "min-w-56",
          focus: { width: "15%", className: "whitespace-normal break-words" },
          render: (row) => matterName(row.matter_id),
        },
        {
          header: "代理费事项",
          className: "min-w-64 max-w-[24rem] whitespace-pre-wrap",
          focus: { width: "20%", className: "whitespace-normal break-words" },
          sortValue: (row) => row.title,
          render: (row) => row.title,
        },
        {
          header: "代理费总额",
          focus: { width: "11%" },
          sortValue: (row) => row.fee,
          render: (row) => formatMoney(row.fee),
        },
        {
          header: "实际现金到账",
          focus: { width: "11%" },
          sortValue: (row) => calculateAgentFee(row).actualCashReceived,
          render: (row) => formatMoney(calculateAgentFee(row).actualCashReceived),
        },
        {
          header: "目标 / 补留个税",
          render: (row) => {
            const calc = calculateAgentFee(row);
            if (calc.mode === "multiFixedRealIncomePassThrough") {
              return `${formatMoney(calc.targetTaxReserve)} / ${formatMoney(calc.personalTaxReserve)}`;
            }
            return `${formatPercent(calc.taxReserveTargetRate)} / ${formatMoney(calc.personalTaxReserve)}`;
          },
        },
        {
          header: "合作方分成",
          render: (row) => {
            const calc = calculateAgentFee(row);
            if (!calc.enableSourceShare) return <MutedDash value={null} />;
            return `${(calc.sourceShareRate * 100).toFixed(2)}% / ${formatMoney(calc.sourceCashPayable)}`;
          },
        },
        {
          header: "账上留下",
          sortValue: (row) => calculateAgentFee(row).retainedCash,
          render: (row) => formatMoney(calculateAgentFee(row).retainedCash),
        },
        {
          header: "我能到手",
          focus: { width: "11%" },
          sortValue: (row) => {
            const calc = calculateAgentFee(row);
            return calc.realIncome ?? calc.availableRealIncome;
          },
          render: (row) => {
            const calc = calculateAgentFee(row);
            return formatMoney(calc.realIncome ?? calc.availableRealIncome);
          },
        },
        {
          header: "应转出",
          sortValue: (row) => calculateAgentFee(row).amountToTransferOut,
          render: (row) => {
            const amount = calculateAgentFee(row).amountToTransferOut;
            return (
              <span className={amount !== null && amount < 0 ? "text-destructive" : ""}>
                {formatMoney(amount)}
              </span>
            );
          },
        },
        {
          header: "测算方式",
          render: (row) => {
            const mode = calculateAgentFee(row).mode;
            const label =
              mode === "sourceShare"
                ? "比例分成模式"
                : mode === "multiFixedRealIncomePassThrough"
                  ? "固定收益模式"
                  : mode === "manualRetainedAmount"
                    ? "固定收益模式"
                    : mode === "fixedAccountRetainedSingle"
                      ? "固定收益模式"
                      : mode === "fixedRealIncomePassThrough"
                        ? "固定收益模式"
                        : mode === "retainedCash"
                          ? "按账上留存"
                          : "基础测算";
            return <StatusPill tone={mode === "basic" ? "warning" : "success"}>{label}</StatusPill>;
          },
        },
        {
          header: "管理费垫付方",
          render: (row) => formatPayer(normalizePayer(row.prepaid_management_fee_payer)),
        },
        {
          header: "财务申请",
          sortValue: (row) => (row.finance_applied ? 1 : 0),
          render: (row) => (
            <YesNoPill value={row.finance_applied} yes="已申请领款" no="未申请领款" />
          ),
        },
        {
          header: "到账确认",
          focus: { width: "10%" },
          sortValue: (row) => (row.payment_received ? 1 : 0),
          render: (row) => <YesNoPill value={row.payment_received} yes="已到账" no="未到账" />,
        },
        {
          header: "备注",
          className: "min-w-64 max-w-96 whitespace-pre-wrap",
          render: (row) => <MutedDash value={row.note} />,
        },
      ]}
      emptyDraft={() => ({
        matter_id: null,
        fee_date: todayStr(),
        title: "",
        fee: 0,
        prepaid_management_fee: 0,
        prepaid_by_user: false,
        prepaid_management_fee_payer: "none",
        tax_reserve_target_rate: null,
        tax_reserve_rate: 0.1,
        firm_tax_withheld_rate: 0,
        firm_tax_withheld_amount: null,
        current_year_agent_fee_total: null,
        source_fee_rate: 0,
        enable_source_share: false,
        source_share_rate: 0.5,
        finance_applied: false,
        payment_received: false,
        desired_retained_cash: null,
        desired_real_income: null,
        total_pass_through_fee: null,
        fixed_real_income: null,
        fixed_account_retained: null,
        distribution_mode: "fixed_income",
        fee_items_json: JSON.stringify([createEmptyFeeItem()]),
        actual_cash_received_total_override: null,
        user_current_account_retained_override: null,
        note: "",
      })}
      validate={(draft) => {
        if (!draft.fee_date) return "请选择代理费日期";
        if (!draft.title?.trim()) return "请填写代理费事项";
        const distributionMode = normalizeDraftDistributionMode(draft.distribution_mode);
        const feeItems = parseFeeItemsDraft(draft.fee_items_json);

        if (distributionMode === "fixed_income") {
          if (feeItems.length === 0) return "请至少添加一笔代理费明细";
          for (const [index, item] of feeItems.entries()) {
            const label = item.id?.trim() || `第 ${index + 1} 笔`;
            if (Number(item.fee) <= 0) return `${label}：代理费金额必须大于 0`;
            if (Number(item.fixedRealIncome) < 0) return `${label}：固定收益不能为负数`;
            const rate = item.taxReserveTargetRate ?? item.taxReserveRate ?? 0.1;
            if (Number(rate) < 0 || Number(rate) > 1)
              return `${label}：目标个税预留比例必须在 0% 到 100% 之间`;
            if (
              item.firmTaxWithheldRate !== null &&
              item.firmTaxWithheldRate !== undefined &&
              (Number(item.firmTaxWithheldRate) < 0 || Number(item.firmTaxWithheldRate) > 1)
            ) {
              return `${label}：所里已预扣比例必须在 0% 到 100% 之间`;
            }
            if (Number(item.firmTaxWithheldAmount ?? 0) < 0) {
              return `${label}：所里已预扣金额不能为负数`;
            }
            if (Number(item.currentYearAgentFeeTotal ?? 0) < 0) {
              return `${label}：今年已累计律师费总额不能为负数`;
            }
            if (Number(item.prepaidManagementFee ?? 0) < 0) {
              return `${label}：预交管理费返还不能为负数`;
            }
            if (
              Number(item.prepaidManagementFee ?? 0) > 0 &&
              (!item.prepaidManagementFeePayer || item.prepaidManagementFeePayer === "none")
            ) {
              return `${label}：填写了预交管理费返还时，请选择垫付方`;
            }
          }
          if (
            draft.actual_cash_received_total_override !== null &&
            draft.actual_cash_received_total_override !== undefined &&
            Number(draft.actual_cash_received_total_override) < 0
          ) {
            return "实际到账总额覆盖值不能为负数";
          }
          return null;
        }

        if (Number(draft.fee) <= 0) return "代理费金额必须大于 0";
        if (Number(draft.prepaid_management_fee ?? 0) < 0) return "预交管理费不能为负数";
        if (
          Number(draft.prepaid_management_fee ?? 0) > 0 &&
          normalizePayer(draft.prepaid_management_fee_payer) === "none"
        ) {
          return "填写了预交管理费返还时，请选择垫付方";
        }
        if (
          (draft.tax_reserve_target_rate !== null && draft.tax_reserve_target_rate !== undefined) ||
          (draft.tax_reserve_rate !== null && draft.tax_reserve_rate !== undefined)
        ) {
          const rate = Number(draft.tax_reserve_target_rate ?? draft.tax_reserve_rate);
          if (rate < 0 || rate > 1) return "目标个税预留比例必须在 0% 到 100% 之间";
        }
        if (draft.firm_tax_withheld_rate !== null && draft.firm_tax_withheld_rate !== undefined) {
          const rate = Number(draft.firm_tax_withheld_rate);
          if (rate < 0 || rate > 1) return "所里已预扣比例必须在 0% 到 100% 之间";
        }
        if (Number(draft.firm_tax_withheld_amount ?? 0) < 0) {
          return "所里已预扣金额不能为负数";
        }
        if (Number(draft.current_year_agent_fee_total ?? 0) < 0) {
          return "今年已累计律师费总额不能为负数";
        }
        if (draft.source_share_rate !== null && draft.source_share_rate !== undefined) {
          const rate = Number(draft.source_share_rate);
          if (rate < 0 || rate > 1) return "合作方分成比例必须在 0% 到 100% 之间";
        }
        return null;
      }}
      formTitle={(isEdit) => (isEdit ? "编辑代理费" : "新增代理费")}
      renderForm={(draft, set) => {
        const distributionMode = normalizeDraftDistributionMode(draft.distribution_mode);
        const isFixedIncome = distributionMode === "fixed_income";

        return (
          <>
            <Field label="所属项目 / 案件">
              <MatterSelect
                value={draft.matter_id ?? null}
                onChange={(value) => set("matter_id", value)}
                matters={matters}
              />
            </Field>
            <Field label="领取日期">
              <Input
                type="date"
                value={draft.fee_date ?? ""}
                onChange={(event) => set("fee_date", event.target.value)}
              />
            </Field>
            <Field label="代理费事项" span={2}>
              <Input
                value={draft.title ?? ""}
                onChange={(event) => set("title", event.target.value)}
              />
            </Field>
            <Field label="分配模式" span={2}>
              <DistributionModeSelect
                value={distributionMode}
                onChange={(value) => {
                  set("distribution_mode", value);
                  set("enable_source_share", isRatioMode(value));
                  if (value === "ratio_split") {
                    set("fee_items_json", null);
                  }
                  if (value === "fixed_income" && !draft.fee_items_json) {
                    set("fee_items_json", JSON.stringify([createEmptyFeeItem()]));
                  }
                }}
              />
            </Field>

            {isFixedIncome ? (
              <>
                <Field label="固定收益明细" span={2}>
                  <MultiFeeItemsEditor
                    value={draft.fee_items_json}
                    onChange={(items) => {
                      set("fee_items_json", JSON.stringify(items));
                      set(
                        "fee",
                        items.reduce((sum, item) => sum + (Number(item.fee) || 0), 0),
                      );
                    }}
                  />
                </Field>
                <Field label="实际到账总额覆盖">
                  <MoneyInput
                    value={draft.actual_cash_received_total_override}
                    onChange={(value) => set("actual_cash_received_total_override", value)}
                  />
                </Field>
              </>
            ) : (
              <>
                <Field label="代理费金额">
                  <MoneyInput value={draft.fee} onChange={(value) => set("fee", value ?? 0)} />
                </Field>
                <Field label="合作方分成比例（%）">
                  <RateInput
                    value={draft.source_share_rate}
                    onChange={(value) => set("source_share_rate", value)}
                  />
                </Field>
                <Field label="目标个税预留比例">
                  <TaxRateInput
                    value={draft.tax_reserve_target_rate ?? draft.tax_reserve_rate}
                    onChange={(value) => {
                      set("tax_reserve_target_rate", value);
                      set("tax_reserve_rate", value);
                    }}
                  />
                </Field>
                <Field label="今年已累计律师费总额">
                  <MoneyInput
                    value={draft.current_year_agent_fee_total}
                    onChange={(value) => set("current_year_agent_fee_total", value)}
                  />
                </Field>
                <Field label="所里已预扣比例（%）">
                  <RateInput
                    value={draft.firm_tax_withheld_rate}
                    onChange={(value) => set("firm_tax_withheld_rate", value)}
                  />
                </Field>
                <Field label="所里已预扣金额">
                  <MoneyInput
                    value={draft.firm_tax_withheld_amount}
                    onChange={(value) => set("firm_tax_withheld_amount", value)}
                  />
                </Field>
                <Field label="预交管理费返还">
                  <MoneyInput
                    value={draft.prepaid_management_fee}
                    onChange={(value) => set("prepaid_management_fee", value ?? 0)}
                  />
                </Field>
                <Field label="预交管理费垫付方">
                  <PayerSelect
                    value={normalizePayer(draft.prepaid_management_fee_payer)}
                    onChange={(value) => {
                      set("prepaid_management_fee_payer", value);
                      set("prepaid_by_user", value === "user");
                    }}
                  />
                </Field>
              </>
            )}

            <Field label="财务申请领款">
              <BooleanSwitch
                checked={draft.finance_applied}
                onChange={(checked) => set("finance_applied", checked)}
                label="已向财务申请领款"
              />
            </Field>
            <Field label="到账确认">
              <BooleanSwitch
                checked={draft.payment_received}
                onChange={(checked) => set("payment_received", checked)}
                label="代理费已到账"
              />
            </Field>
            <Field label="备注" span={2}>
              <Textarea
                value={draft.note ?? ""}
                onChange={(event) => set("note", event.target.value)}
              />
            </Field>
            <Field label="实时测算" span={2}>
              <AgentFeePreview draft={draft} />
            </Field>
          </>
        );
      }}
    />
  );
}

function AgentFeeSummary({ rows }: { rows: AgentFee[] }) {
  const totals = rows.reduce(
    (sum, row) => {
      const calc = calculateAgentFee(row);
      sum.fee += calc.fee;
      sum.actualCashReceived += calc.actualCashReceived;
      sum.retainedCash += calc.retainedCash ?? 0;
      sum.realIncome += calc.realIncome ?? calc.availableRealIncome;
      sum.amountToTransferOut += calc.amountToTransferOut ?? 0;
      sum.sourceCashPayable += calc.sourceCashPayable ?? 0;
      sum.unfinished += calc.mode === "basic" ? 1 : 0;
      sum.pendingApplication += row.finance_applied ? 0 : 1;
      sum.pendingReceipt += row.payment_received ? 0 : 1;
      return sum;
    },
    {
      fee: 0,
      actualCashReceived: 0,
      retainedCash: 0,
      realIncome: 0,
      amountToTransferOut: 0,
      sourceCashPayable: 0,
      unfinished: 0,
      pendingApplication: 0,
      pendingReceipt: 0,
    },
  );

  return (
    <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <SummaryCard label="代理费总额" value={formatMoney(totals.fee)} />
      <SummaryCard label="实际现金到账" value={formatMoney(totals.actualCashReceived)} />
      <SummaryCard label="账上留下" value={formatMoney(totals.retainedCash)} />
      <SummaryCard label="我能到手" value={formatMoney(totals.realIncome)} />
      <SummaryCard label="应转出金额" value={formatMoney(totals.amountToTransferOut)} />
      <SummaryCard label="支付合作方" value={formatMoney(totals.sourceCashPayable)} />
      <SummaryCard label="待补充测算" value={`${totals.unfinished} 笔`} />
      <SummaryCard label="待申请领款" value={`${totals.pendingApplication} 笔`} />
      <SummaryCard label="待确认到账" value={`${totals.pendingReceipt} 笔`} />
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <Card className="rounded-md">
      <CardContent className="p-4">
        <div className="text-xs leading-5 text-muted-foreground">{label}</div>
        <div className="mt-2 text-lg font-semibold leading-7 text-foreground">{value}</div>
      </CardContent>
    </Card>
  );
}

function AgentFeePreview({ draft }: { draft: Partial<AgentFee> }) {
  const calc = calculateAgentFee(draft);
  if (calc.mode === "multiFixedRealIncomePassThrough") {
    return <MultiAgentFeePreview calc={calc} />;
  }
  if (calc.mode === "manualRetainedAmount") {
    return <ManualRetainedPreview calc={calc} />;
  }

  const baseRows = [
    ["管理费", calc.managementFee],
    ["差旅报销", calc.travelReimbursement],
    ["工资基数", calc.wageBase],
    ["绩效预留", calc.performanceReserve],
    ["目标个税预留", calc.targetTaxReserve],
    ["所里已预扣税款", calc.firmTaxWithheld],
    ["个人账户补充预留", calc.personalTaxReserve],
    ["应补发工资", calc.payableWage],
    ["预交管理费返还", calc.prepaidManagementFeeReturn],
    ["实际现金到账", calc.actualCashReceived],
  ] as const;
  const jointRows = [
    ["共同收益池", calc.grossJointIncome],
    ["可分配净收益", calc.netDistributableIncome],
    ["合作方最终收益", calc.sourceFinalIncome],
    ["朱潇宇律师最终收益", calc.userFinalIncome],
  ] as const;
  const passThroughRows = [
    ["总走账金额", calc.totalPassThroughFee],
    ["固定真实收益总额", calc.fixedRealIncome],
    ["本次对应固定真实收益", calc.currentFixedRealIncome],
  ] as const;
  const cashRows = [
    ["支付合作方", calc.sourceCashPayable],
    ["朱潇宇当前现金收益", calc.userCurrentCashIncome ?? calc.cashIncome],
    ["个人账户补充预留", calc.userTaxReserveKept],
    ["本人垫付管理费返还", calc.userPrepaidReturnKept],
    ["非本人垫付返还转出", calc.nonUserPrepaidReturnToTransfer],
    ["朱潇宇账户当前留下", calc.retainedCash],
    ["应转出金额", calc.amountToTransferOut],
  ] as const;
  const recommendationContext = getTaxReserveRecommendationContext(
    draft.current_year_agent_fee_total,
  );

  return (
    <div className="rounded-md border border-border bg-muted/25 p-4">
      <div className="mb-3 rounded-md border border-border bg-background px-3 py-2 text-xs leading-5 text-foreground">
        目标个税预留比例为 {(calc.taxReserveTargetRate * 100).toFixed(2)}
        %，目标个税预留金额为 {formatMoney(calc.targetTaxReserve)}；所里已预扣{" "}
        {formatMoney(calc.firmTaxWithheld)}，个人账户补充预留为{" "}
        {formatMoney(calc.personalTaxReserve)}。个人账户补充预留 = max(目标个税预留 -
        所里已预扣税款, 0)。
      </div>
      <div className="space-y-4">
        <PreviewSection title="一、基础测算" rows={baseRows} />
        <TextPreviewSection
          title="个税推荐"
          rows={[
            [
              "当前已累计律师费总额",
              formatOptionalMoney(recommendationContext.currentYearAgentFeeTotal),
            ],
            [
              "距离 18 万元提示阈值",
              formatOptionalMoney(recommendationContext.distanceToWarningThreshold),
            ],
            ["系统推荐目标个税预留比例", formatPercent(calc.recommendedTaxReserveTargetRate)],
            ["用户实际选择目标个税预留比例", formatPercent(calc.taxReserveTargetRate)],
          ]}
        />
        <PreviewSection title="二、共同收益池" rows={jointRows} />
        {calc.enableSourceShare && (
          <div className="rounded-md border border-border bg-background px-3 py-2 text-xs leading-5 text-foreground">
            合作方分成比例 {(calc.sourceShareRate * 100).toFixed(2)}
            %。绩效预留未来归朱潇宇律师所有，已从朱潇宇律师当前现金收益中扣减。
          </div>
        )}
        {calc.mode === "fixedRealIncomePassThrough" && (
          <>
            <PreviewSection title="三、走账固定留费" rows={passThroughRows} />
            <div className="rounded-md border border-border bg-background px-3 py-2 text-xs leading-5 text-foreground">
              本次进账占比{" "}
              {calc.installmentRatio === null
                ? "-"
                : `${(calc.installmentRatio * 100).toFixed(2)}%`}
              。固定真实收益按该占比折算，个人账户补充预留只影响账户应留下金额和本次应转出金额，不改变本次固定真实收益。
            </div>
          </>
        )}
        {calc.mode === "fixedAccountRetainedSingle" && (
          <div className="rounded-md border border-border bg-background px-3 py-2 text-xs leading-5 text-foreground">
            本单按固定账户留存模式测算，不使用合作方分成比例。系统以实际现金到账扣除本人账户固定留存后倒推应转出金额。
          </div>
        )}
        <PreviewSection title="四、现金流分配" rows={cashRows} />
        <PreviewSection
          title="五、最终收益结构"
          rows={[
            ["合作方当前现金收益", calc.sourceCashPayable],
            ["合作方绩效预留", 0],
            ["合作方合计收益", calc.sourceFinalIncome],
            ["朱潇宇当前现金收益", calc.userCurrentCashIncome ?? calc.cashIncome],
            ["朱潇宇绩效预留", calc.performanceReserve],
            ["朱潇宇合计收益", calc.userFinalIncome ?? calc.realIncome],
          ]}
        />
      </div>
      <div className="mt-4 space-y-2 text-xs leading-5 text-muted-foreground">
        {calc.warnings.map((warning) => (
          <div
            key={warning}
            className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-warning-foreground"
          >
            {warning}
          </div>
        ))}
        {calc.explanation.map((item) => (
          <p key={item}>{item}</p>
        ))}
      </div>
    </div>
  );
}

function MultiAgentFeePreview({ calc }: { calc: ReturnType<typeof calculateAgentFee> }) {
  const totals = calc.multiTotals;
  if (!totals) return null;

  return (
    <div className="rounded-md border border-border bg-muted/25 p-4">
      <div className="mb-3 rounded-md border border-border bg-background px-3 py-2 text-xs leading-5 text-foreground">
        固定收益模式：共 {totals.itemCount} 笔，逐笔计算后汇总倒推应转出金额。
      </div>

      <div className="space-y-4">
        <TextPreviewSection
          title="一、代理费概览"
          rows={[
            ["代理费笔数", `${totals.itemCount} 笔`],
            ["每笔代理费金额", calc.feeItems.map((item) => formatMoney(item.fee)).join("、")],
            [
              "每笔固定收益",
              calc.feeItems.map((item) => formatMoney(item.fixedRealIncome)).join("、"),
            ],
            ["代理费合计", formatMoney(totals.feeTotal)],
            ["固定收益合计", formatMoney(totals.fixedRealIncomeTotal)],
            [
              "系统推荐目标个税预留比例",
              calc.feeItems
                .map((item) => formatPercent(item.recommendedTaxReserveTargetRate))
                .join("、"),
            ],
            [
              "用户实际选择目标个税预留比例",
              calc.feeItems.map((item) => formatPercent(item.taxReserveTargetRate)).join("、"),
            ],
          ]}
        />

        <div>
          <div className="mb-2 text-xs font-medium leading-5 text-foreground">二、逐笔测算表</div>
          <div className="overflow-x-auto rounded-md border border-border bg-background">
            <table className="w-full min-w-[86rem] border-separate border-spacing-0 text-xs">
              <thead className="bg-muted/60 text-muted-foreground">
                <tr>
                  {[
                    "明细",
                    "代理费",
                    "管理费",
                    "差旅",
                    "工资基数",
                    "绩效预留",
                    "目标个税",
                    "所里预扣",
                    "个人补留",
                    "应补工资",
                    "管理费返还",
                    "垫付方",
                    "实际到账",
                    "当前现金收益",
                    "账户应留",
                    "真实收益校验",
                  ].map((header) => (
                    <th
                      key={header}
                      className="border-b border-border px-3 py-2 text-left font-medium"
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {calc.feeItems.map((item) => (
                  <tr key={item.id} className="align-top">
                    <td className="border-b border-border px-3 py-2">{item.id}</td>
                    <td className="border-b border-border px-3 py-2">{formatMoney(item.fee)}</td>
                    <td className="border-b border-border px-3 py-2">
                      {formatMoney(item.managementFee)}
                    </td>
                    <td className="border-b border-border px-3 py-2">
                      {formatMoney(item.travelReimbursement)}
                    </td>
                    <td className="border-b border-border px-3 py-2">
                      {formatMoney(item.wageBase)}
                    </td>
                    <td className="border-b border-border px-3 py-2">
                      {formatMoney(item.performanceReserve)}
                    </td>
                    <td className="border-b border-border px-3 py-2">
                      {formatPercent(item.taxReserveTargetRate)} /{" "}
                      {formatMoney(item.targetTaxReserve)}
                    </td>
                    <td className="border-b border-border px-3 py-2">
                      {formatPercent(item.firmTaxWithheldRate)} /{" "}
                      {formatMoney(item.firmTaxWithheld)}
                    </td>
                    <td className="border-b border-border px-3 py-2">
                      {formatMoney(item.personalTaxReserve)}
                    </td>
                    <td className="border-b border-border px-3 py-2">
                      {formatMoney(item.payableWage)}
                    </td>
                    <td className="border-b border-border px-3 py-2">
                      {formatMoney(item.prepaidManagementFeeReturn)}
                    </td>
                    <td className="border-b border-border px-3 py-2">
                      {formatPayer(item.prepaidManagementFeePayer)}
                    </td>
                    <td className="border-b border-border px-3 py-2">
                      {formatMoney(item.actualCashReceived)}
                    </td>
                    <td className="border-b border-border px-3 py-2">
                      {formatMoney(item.userCurrentCashIncome)}
                    </td>
                    <td className="border-b border-border px-3 py-2">
                      {formatMoney(item.userCurrentAccountRetained)}
                    </td>
                    <td className="border-b border-border px-3 py-2">
                      {Math.abs(item.realIncomeDelta) <= 0.01
                        ? "通过"
                        : formatMoney(item.realIncomeDelta)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <PreviewSection
          title="三、汇总留存"
          rows={[
            ["当前现金收益合计", totals.userCurrentCashIncomeTotal],
            ["目标个税预留合计", totals.targetTaxReserveTotal],
            ["所里已预扣税款合计", totals.firmTaxWithheldTotal],
            ["个人账户补充预留合计", totals.personalTaxReserveTotal],
            ["本人预交管理费返还合计", totals.userPrepaidReturnKeptTotal],
            ["本人账户应留合计", totals.userCurrentAccountRetainedTotal],
            ["未来绩效预留合计", totals.performanceReserveTotal],
            ["最终真实收益合计", totals.fixedRealIncomeTotal],
          ]}
        />

        <PreviewSection
          title="四、应转出金额"
          rows={[
            ["系统测算实际到账合计", totals.calculatedActualCashReceivedTotal],
            ["用户填写实际到账总额", totals.actualCashReceivedTotalOverride],
            ["最终采用实际到账总额", totals.actualCashReceivedTotal],
            ["本人账户应留合计", totals.userCurrentAccountRetainedTotal],
            ["应转出金额", calc.amountToTransferOut],
          ]}
        />

        <TextPreviewSection
          title="五、现金流校验"
          rows={[
            ["实际到账总额", formatMoney(totals.actualCashReceivedTotal)],
            [
              "本人账户应留合计 + 应转出金额",
              `${formatMoney(totals.userCurrentAccountRetainedTotal)} + ${formatMoney(calc.amountToTransferOut)}`,
            ],
          ]}
        />

        <TextPreviewSection
          title="六、个税汇总公式"
          rows={[
            ["个人账户补充预留合计", "逐笔 sum(max(目标个税预留 - 所里已预扣税款, 0))"],
            [
              "本次合计",
              `${formatMoney(totals.personalTaxReserveTotal)}，不使用总额相减抵扣其他笔`,
            ],
          ]}
        />
      </div>

      <div className="mt-4 space-y-2 text-xs leading-5 text-muted-foreground">
        {calc.warnings.map((warning) => (
          <div
            key={warning}
            className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-warning-foreground"
          >
            {warning}
          </div>
        ))}
        {calc.explanation.map((item) => (
          <p key={item}>{item}</p>
        ))}
      </div>
    </div>
  );
}

function ManualRetainedPreview({ calc }: { calc: ReturnType<typeof calculateAgentFee> }) {
  return (
    <div className="rounded-md border border-border bg-muted/25 p-4">
      <PreviewSection
        title="手动账户留存倒推"
        rows={[
          ["本次实际到账", calc.actualCashReceived],
          ["本人账户实际留存", calc.retainedCash],
          ["应转出金额", calc.amountToTransferOut],
        ]}
      />
      <div className="mt-4 space-y-2 text-xs leading-5 text-muted-foreground">
        {calc.warnings.map((warning) => (
          <div
            key={warning}
            className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-warning-foreground"
          >
            {warning}
          </div>
        ))}
        {calc.explanation.map((item) => (
          <p key={item}>{item}</p>
        ))}
      </div>
    </div>
  );
}

function PreviewSection({
  title,
  rows,
}: {
  title: string;
  rows: readonly (readonly [string, number | null | undefined])[];
}) {
  return (
    <div>
      <div className="mb-2 text-xs font-medium leading-5 text-foreground">{title}</div>
      <div className="grid grid-cols-1 gap-x-5 gap-y-2 text-sm sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="grid min-h-8 min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-border/60 py-1.5"
          >
            <span className="min-w-0 break-words [overflow-wrap:anywhere] text-muted-foreground">
              {label}
            </span>
            <span
              className={
                value !== null && value !== undefined && value < 0
                  ? "min-w-0 text-right font-medium text-destructive"
                  : "min-w-0 text-right font-medium"
              }
            >
              {formatMoney(value)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TextPreviewSection({
  title,
  rows,
}: {
  title: string;
  rows: readonly (readonly [string, string])[];
}) {
  return (
    <div>
      <div className="mb-2 text-xs font-medium leading-5 text-foreground">{title}</div>
      <div className="grid grid-cols-1 gap-x-5 gap-y-2 text-sm sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="grid min-h-8 min-w-0 grid-cols-1 gap-1 border-b border-border/60 py-1.5 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)] sm:items-center sm:gap-4"
          >
            <span className="min-w-0 break-words [overflow-wrap:anywhere] text-muted-foreground">
              {label}
            </span>
            <span className="min-w-0 break-words text-left font-medium [overflow-wrap:anywhere] sm:text-right">
              {value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function MultiFeeItemsEditor({
  value,
  onChange,
}: {
  value: string | null | undefined;
  onChange: (items: FeeItemInput[]) => void;
}) {
  const items = parseFeeItemsDraft(value);
  const nextItems = items.length > 0 ? items : [createEmptyFeeItem()];
  const updateItem = (index: number, patch: Partial<FeeItemInput>) => {
    onChange(
      nextItems.map((item, currentIndex) =>
        currentIndex === index ? { ...item, ...patch } : item,
      ),
    );
  };

  return (
    <div className="space-y-3">
      {nextItems.map((item, index) => (
        <div key={index} className="rounded-md border border-border bg-background p-3">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="text-sm font-medium text-foreground">第 {index + 1} 笔</div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground"
              onClick={() =>
                onChange(nextItems.filter((_, currentIndex) => currentIndex !== index))
              }
              disabled={nextItems.length <= 1}
              aria-label="删除明细"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="space-y-1.5">
              <span className="text-xs leading-5 text-muted-foreground">明细名称</span>
              <Input
                value={item.id ?? ""}
                onChange={(event) => updateItem(index, { id: event.target.value })}
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs leading-5 text-muted-foreground">代理费金额</span>
              <MoneyInput
                value={item.fee}
                onChange={(nextValue) => updateItem(index, { fee: nextValue ?? 0 })}
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs leading-5 text-muted-foreground">固定收益</span>
              <MoneyInput
                value={item.fixedRealIncome}
                onChange={(nextValue) => updateItem(index, { fixedRealIncome: nextValue ?? 0 })}
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs leading-5 text-muted-foreground">目标个税预留比例</span>
              <TaxRateInput
                value={item.taxReserveTargetRate ?? item.taxReserveRate ?? 0.1}
                onChange={(nextValue) =>
                  updateItem(index, { taxReserveTargetRate: nextValue, taxReserveRate: nextValue })
                }
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs leading-5 text-muted-foreground">今年已累计律师费总额</span>
              <MoneyInput
                value={item.currentYearAgentFeeTotal}
                onChange={(nextValue) =>
                  updateItem(index, { currentYearAgentFeeTotal: nextValue ?? null })
                }
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs leading-5 text-muted-foreground">所里已预扣比例（%）</span>
              <RateInput
                value={item.firmTaxWithheldRate ?? 0}
                onChange={(nextValue) => updateItem(index, { firmTaxWithheldRate: nextValue })}
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs leading-5 text-muted-foreground">所里已预扣金额</span>
              <MoneyInput
                value={item.firmTaxWithheldAmount}
                onChange={(nextValue) =>
                  updateItem(index, { firmTaxWithheldAmount: nextValue ?? null })
                }
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs leading-5 text-muted-foreground">预交管理费返还</span>
              <MoneyInput
                value={item.prepaidManagementFee}
                onChange={(nextValue) =>
                  updateItem(index, { prepaidManagementFee: nextValue ?? 0 })
                }
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs leading-5 text-muted-foreground">预交管理费垫付方</span>
              <PayerSelect
                value={item.prepaidManagementFeePayer ?? "none"}
                onChange={(nextValue) =>
                  updateItem(index, { prepaidManagementFeePayer: nextValue })
                }
              />
            </label>
          </div>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={() => onChange([...nextItems, createEmptyFeeItem()])}
      >
        <Plus className="h-4 w-4" />
        添加一笔代理费
      </Button>
    </div>
  );
}

function PayerSelect({
  value,
  onChange,
}: {
  value: PrepaidManagementFeePayer;
  onChange: (value: PrepaidManagementFeePayer) => void;
}) {
  return (
    <Select
      value={value}
      onValueChange={(nextValue) => onChange(nextValue as PrepaidManagementFeePayer)}
    >
      <SelectTrigger className="h-10">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">无预交管理费</SelectItem>
        <SelectItem value="user">本人垫付</SelectItem>
        <SelectItem value="partner">合作方垫付</SelectItem>
        <SelectItem value="other">其他人垫付</SelectItem>
      </SelectContent>
    </Select>
  );
}

function DistributionModeSelect({
  value,
  onChange,
}: {
  value: DistributionMode;
  onChange: (value: DistributionMode) => void;
}) {
  return (
    <Select value={value} onValueChange={(nextValue) => onChange(nextValue as DistributionMode)}>
      <SelectTrigger className="h-10">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {DISTRIBUTION_MODE_OPTIONS.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function TaxRateInput({
  value,
  onChange,
}: {
  value: number | null | undefined;
  onChange: (value: number) => void;
}) {
  const rate = Number.isFinite(Number(value)) ? Number(value) : 0.1;
  const percent = rate * 100;
  const quickValue = [0.05, 0.1, 0.15, 0.2].some((item) => Math.abs(item - rate) < 0.0001)
    ? String(rate)
    : "custom";

  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-[9rem_1fr]">
      <Select
        value={quickValue}
        onValueChange={(nextValue) => nextValue !== "custom" && onChange(Number(nextValue))}
      >
        <SelectTrigger className="h-10">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="0.05">5%</SelectItem>
          <SelectItem value="0.1">10%</SelectItem>
          <SelectItem value="0.15">15%</SelectItem>
          <SelectItem value="0.2">20%</SelectItem>
          <SelectItem value="custom">自定义</SelectItem>
        </SelectContent>
      </Select>
      <Input
        type="number"
        min="0"
        max="100"
        step="0.01"
        value={Number.isFinite(percent) ? percent : 10}
        onChange={(event) => onChange((Number(event.target.value) || 10) / 100)}
      />
    </div>
  );
}

function RateInput({
  value,
  onChange,
}: {
  value: number | null | undefined;
  onChange: (value: number) => void;
}) {
  const rate = Number.isFinite(Number(value)) ? Number(value) : 0;
  const percent = rate * 100;

  return (
    <Input
      type="number"
      min="0"
      max="100"
      step="0.01"
      value={Number.isFinite(percent) ? percent : 0}
      onChange={(event) => onChange((Number(event.target.value) || 0) / 100)}
    />
  );
}

function MoneyInput({
  value,
  onChange,
}: {
  value: number | null | undefined;
  onChange: (value: number | null) => void;
}) {
  return (
    <Input
      type="number"
      min="0"
      step="0.01"
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))}
    />
  );
}

function createEmptyFeeItem(): FeeItemInput {
  return {
    id: "",
    fee: 0,
    fixedRealIncome: 0,
    taxReserveTargetRate: 0.1,
    taxReserveRate: 0.1,
    firmTaxWithheldRate: 0,
    firmTaxWithheldAmount: null,
    currentYearAgentFeeTotal: null,
    prepaidManagementFee: 0,
    prepaidManagementFeePayer: "none",
  };
}

function parseFeeItemsDraft(value: unknown): FeeItemInput[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(normalizeFeeItemDraft);
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeFeeItemDraft);
  } catch {
    return [];
  }
}

function normalizeFeeItemDraft(value: unknown): FeeItemInput {
  const row = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    id: typeof row.id === "string" ? row.id : "",
    fee: Number(row.fee ?? 0),
    fixedRealIncome: Number(row.fixedRealIncome ?? 0),
    taxReserveTargetRate: Number(row.taxReserveTargetRate ?? row.taxReserveRate ?? 0.1),
    taxReserveRate: Number(row.taxReserveRate ?? 0.1),
    firmTaxWithheldRate: Number(row.firmTaxWithheldRate ?? 0),
    firmTaxWithheldAmount:
      row.firmTaxWithheldAmount === null || row.firmTaxWithheldAmount === undefined
        ? null
        : Number(row.firmTaxWithheldAmount),
    currentYearAgentFeeTotal:
      row.currentYearAgentFeeTotal === null || row.currentYearAgentFeeTotal === undefined
        ? null
        : Number(row.currentYearAgentFeeTotal),
    prepaidManagementFee: Number(row.prepaidManagementFee ?? 0),
    prepaidManagementFeePayer: normalizePayer(row.prepaidManagementFeePayer),
  };
}

function normalizePayer(value: unknown): PrepaidManagementFeePayer {
  return value === "user" || value === "partner" || value === "other" ? value : "none";
}

function normalizeDraftDistributionMode(value: unknown): DistributionMode {
  if (
    value === "ratio_split" ||
    value === "ratio_final_equal_split" ||
    value === "ratio_custom_split"
  ) {
    return "ratio_split";
  }
  if (
    value === "fixed_income" ||
    value === "fixed_real_income_single" ||
    value === "fixed_account_retained_single" ||
    value === "multi_fixed_real_income" ||
    value === "multi_fixed_real_income_pass_through" ||
    value === "manual_retained_amount" ||
    value === "fixed_real_income_pass_through"
  ) {
    return "fixed_income";
  }
  return "fixed_income";
}

function isRatioMode(value: DistributionMode) {
  return value === "ratio_split";
}

function formatPayer(value: PrepaidManagementFeePayer) {
  if (value === "user") return "本人垫付";
  if (value === "partner") return "合作方垫付";
  if (value === "other") return "其他人垫付";
  return "无";
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(2)}%`;
}

function formatOptionalMoney(value: number | null | undefined) {
  return value === null || value === undefined ? "未填写" : formatMoney(value);
}
