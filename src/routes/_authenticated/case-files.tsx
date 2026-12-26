import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Route as RouteIcon, UploadCloud } from "lucide-react";
import { PageHeader } from "@/components/page-bits";
import { CaseWorkspaceNav } from "@/components/case-workspace-nav";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  formatRuleDuration,
  getCaseRules,
  getDeadlineRulesForNode,
  getCaseTypeCode,
  getProcedureNodes,
} from "@/renderer/services/legal-deadline-service";
import { useAttachLegalDocument } from "@/renderer/services/legal-stage-workflow-service";
import { discardImportedFile } from "@/renderer/services/file-service";
import { formatFileSize, saveFileToArchive } from "@/lib/file-archive";
import { todayStr, useList, type DeadlineRule, type Matter } from "@/lib/db";
import { useCaseMatterContext } from "@/hooks/use-case-matter-context";
import { supportsCaseMajorEvents } from "@/lib/case-context";

export const Route = createFileRoute("/_authenticated/case-files")({
  component: CaseFilesPage,
});

const EMPTY_LIST: never[] = [];

const categories = [
  ["evidence", "证据材料"],
  ["court_document", "法院文书"],
  ["procuratorate_document", "检察院文书"],
  ["public_security_document", "公安机关文书"],
  ["lawyer_work_product", "律师工作成果"],
  ["meeting_record", "会见/沟通记录"],
  ["other", "其他"],
] as const;

function CaseFilesPage() {
  const mattersQuery = useList("matters");
  const matters = mattersQuery.data ?? EMPTY_LIST;
  const rules = useList("deadline_rules").data ?? EMPTY_LIST;
  const procedureNodes = useList("procedure_nodes").data ?? EMPTY_LIST;
  const positions = useList("case_deadline_positions").data ?? EMPTY_LIST;
  const documents = useList("documents").data ?? EMPTY_LIST;
  const attachLegalDocument = useAttachLegalDocument();

  const caseMatters = useMemo(
    () => matters.filter((matter) => getCaseTypeCode(matter.type) !== "other"),
    [matters],
  );
  const { selectedMatter, selectMatter } = useCaseMatterContext({
    allMatters: matters,
    eligibleMatters: caseMatters,
    loading: mattersQuery.isLoading,
  });
  const currentPosition = selectedMatter
    ? (positions.find((item) => item.case_id === selectedMatter.id) ?? null)
    : null;
  const caseType = selectedMatter ? getCaseTypeCode(selectedMatter.type) : "other";
  const caseRules = useMemo(() => getCaseRules(rules, caseType), [caseType, rules]);
  const nodes = useMemo(
    () => (caseType === "criminal" ? getProcedureNodes(procedureNodes, caseType) : []),
    [caseType, procedureNodes],
  );
  const [stageGroup, setStageGroup] = useState("");
  const [nodeCode, setNodeCode] = useState("");
  const [ruleId, setRuleId] = useState("");
  const groupNodes = nodes.filter((node) => node.stage_group === stageGroup);
  const selectedNode = nodes.find((node) => node.stage_code === nodeCode) ?? null;
  const ruleOptions =
    caseType === "criminal" ? getDeadlineRulesForNode(rules, nodeCode, caseType) : caseRules;
  const selectedRule = ruleOptions.find((rule) => rule.id === ruleId) ?? ruleOptions[0] ?? null;
  const [draft, setDraft] = useState({
    category: "other",
    documentDate: todayStr(),
    receivedDate: "",
    issuedBy: "",
    documentNumber: "",
    tags: "",
    description: "",
    useDocumentDateAsStageStartDate: true,
  });
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    const currentNode =
      nodes.find((node) => node.stage_code === currentPosition?.current_stage_code) ?? null;
    const initialNode = currentNode ?? nodes[0] ?? null;
    setStageGroup(initialNode?.stage_group ?? "");
    setNodeCode(initialNode?.stage_code ?? caseRules[0]?.stage_code ?? "");
    setRuleId(
      currentPosition?.deadline_rule_id ??
        getDeadlineRulesForNode(rules, initialNode?.stage_code ?? "", caseType)[0]?.id ??
        caseRules[0]?.id ??
        "",
    );
  }, [
    caseRules,
    caseType,
    currentPosition?.current_stage_code,
    currentPosition?.deadline_rule_id,
    nodes,
    rules,
    selectedMatter?.id,
  ]);

  useEffect(() => {
    if (caseType !== "criminal") return;
    const firstNode = groupNodes[0];
    if (firstNode && !groupNodes.some((node) => node.stage_code === nodeCode)) {
      setNodeCode(firstNode.stage_code);
    }
  }, [caseType, groupNodes, nodeCode]);

  useEffect(() => {
    if (!ruleOptions.some((rule) => rule.id === ruleId)) {
      setRuleId(ruleOptions[0]?.id ?? "");
    }
  }, [ruleId, ruleOptions]);

  const linkedDocs = selectedMatter
    ? documents.filter((document) => document.matter_id === selectedMatter.id)
    : [];

  const uploadAndBind = async () => {
    const targetStageCode =
      selectedNode?.stage_code ?? selectedRule?.linked_stage_code ?? selectedRule?.stage_code ?? "";
    if (!selectedMatter || !targetStageCode) {
      toast.error("请先选择案件和绑定节点");
      return;
    }
    setUploading(true);
    let importedFile: Awaited<ReturnType<typeof saveFileToArchive>> = null;
    try {
      importedFile = await saveFileToArchive();
      if (!importedFile) return;

      await attachLegalDocument.mutateAsync({
        caseId: selectedMatter.id,
        expectedPositionId: currentPosition?.id ?? null,
        expectedCurrentStageCode: currentPosition?.current_stage_code ?? null,
        targetStageCode,
        startDate: draft.documentDate || todayStr(),
        deadlineRuleId: selectedRule?.id ?? null,
        setAsCurrent: draft.useDocumentDateAsStageStartDate,
        notes: buildDocumentNotes(importedFile.size, draft.description),
        document: {
          fileName: importedFile.name,
          fileType: importedFile.type || importedFile.name.split(".").pop() || "",
          category: draft.category,
          documentDate: draft.documentDate || todayStr(),
          receivedDate: draft.receivedDate,
          issuedBy: draft.issuedBy,
          documentNumber: draft.documentNumber,
          version: "v1",
          link: importedFile.link,
          linkedTimelineNodeId: selectedNode?.id ?? selectedRule?.id ?? "",
          tags: draft.tags,
        },
      });
    } catch (error) {
      let cleanupFailed = false;
      if (importedFile) {
        try {
          await discardImportedFile(importedFile);
        } catch {
          cleanupFailed = true;
        }
      }
      const message = error instanceof Error ? error.message : "文件上传失败";
      toast.error(
        cleanupFailed ? `${message}。文件已保留，保存结果可能已生效，请刷新页面确认。` : message,
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="案件文件上传"
        description="上传文件到本地 files 目录，并绑定到法定期限时间轴节点。"
        actions={
          <Button asChild variant="outline">
            <Link
              to="/case-timeline"
              search={selectedMatter ? { matterId: selectedMatter.id } : {}}
              data-case-route-link="/case-timeline"
            >
              <RouteIcon className="h-4 w-4" />
              返回时间轴
            </Link>
          </Button>
        }
      />

      <div className="mb-4 max-w-xl">
        <label className="text-sm font-medium">选择案件</label>
        <select
          data-case-context-select
          className="mt-2 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          value={selectedMatter?.id ?? ""}
          onChange={(event) => selectMatter(event.target.value)}
        >
          {caseMatters.map((matter) => (
            <option key={matter.id} value={matter.id}>
              {matter.name}
            </option>
          ))}
        </select>
      </div>

      {selectedMatter && (
        <CaseWorkspaceNav
          matterId={selectedMatter.id}
          currentPath="/case-files"
          showMajorEvents={supportsCaseMajorEvents(selectedMatter.type)}
        />
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
        <Card className="rounded-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">上传并绑定节点</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {caseType === "criminal" ? (
              <>
                <Field label="阶段组">
                  <select
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={stageGroup}
                    onChange={(event) => setStageGroup(event.target.value)}
                  >
                    {[...new Set(nodes.map((node) => node.stage_group))].map((group) => (
                      <option key={group} value={group}>
                        {stageGroupLabel(group)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="绑定程序节点">
                  <select
                    data-case-files-stage-node
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={nodeCode}
                    onChange={(event) => setNodeCode(event.target.value)}
                  >
                    {groupNodes.map((node) => (
                      <option key={node.id} value={node.stage_code}>
                        {node.stage_name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="期限规则">
                  <select
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={ruleId}
                    onChange={(event) => setRuleId(event.target.value)}
                  >
                    {ruleOptions.map((rule) => (
                      <option key={rule.id} value={rule.id}>
                        {rule.stage_name}
                      </option>
                    ))}
                  </select>
                </Field>
              </>
            ) : (
              <Field label="绑定法定期限节点">
                <select
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={ruleId}
                  onChange={(event) => setRuleId(event.target.value)}
                >
                  {caseRules.map((rule) => (
                    <option key={rule.id} value={rule.id}>
                      {rule.stage_name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {selectedRule && (
              <div className="rounded-md border border-border bg-muted/20 p-3 text-sm leading-6 text-muted-foreground">
                <div>起算规则：{selectedRule.start_trigger}</div>
                <div>法定期限：{formatRuleDuration(selectedRule)}</div>
                <div>法律依据：{selectedRule.legal_basis ?? "未维护"}</div>
              </div>
            )}
            {!selectedRule && selectedNode && (
              <div className="rounded-md border border-border bg-muted/20 p-3 text-sm leading-6 text-muted-foreground">
                当前程序节点没有单独的期限规则，仍可绑定文件；如勾选移动当前位置，期限将显示为待补充。
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="文件类别">
                <select
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={draft.category}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, category: event.target.value }))
                  }
                >
                  {categories.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="文书日期">
                <Input
                  type="date"
                  value={draft.documentDate}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, documentDate: event.target.value }))
                  }
                />
              </Field>
              <Field label="收到日期">
                <Input
                  type="date"
                  value={draft.receivedDate}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, receivedDate: event.target.value }))
                  }
                />
              </Field>
              <Field label="出具机关">
                <Input
                  value={draft.issuedBy}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, issuedBy: event.target.value }))
                  }
                />
              </Field>
              <Field label="文号">
                <Input
                  value={draft.documentNumber}
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, documentNumber: event.target.value }))
                  }
                />
              </Field>
              <Field label="标签">
                <Input
                  value={draft.tags}
                  onChange={(event) => setDraft((prev) => ({ ...prev, tags: event.target.value }))}
                  placeholder="退补, 审查起诉"
                />
              </Field>
            </div>
            <label className="flex items-center gap-2 rounded-md border border-border bg-background p-3 text-sm">
              <input
                type="checkbox"
                checked={draft.useDocumentDateAsStageStartDate}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    useDocumentDateAsStageStartDate: event.target.checked,
                  }))
                }
              />
              以文书日期作为该节点起算日期，并移动当前案件位置
            </label>
            <Field label="说明">
              <Textarea
                value={draft.description}
                onChange={(event) =>
                  setDraft((prev) => ({ ...prev, description: event.target.value }))
                }
              />
            </Field>
            <Button type="button" className="w-full" disabled={uploading} onClick={uploadAndBind}>
              <UploadCloud className="h-4 w-4" />
              {uploading ? "正在导入..." : "选择文件并绑定"}
            </Button>
          </CardContent>
        </Card>

        <Card className="rounded-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">本案已绑定文件</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {linkedDocs.length === 0 ? (
              <div className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                暂无绑定文件。
              </div>
            ) : (
              linkedDocs.map((document) => (
                <div
                  key={document.id}
                  className="rounded-md border border-border bg-background p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-medium">{document.file_name}</div>
                      <div className="mt-1 text-xs leading-5 text-muted-foreground">
                        {document.doc_date || "未填日期"} · {categoryLabel(document.category)}
                      </div>
                    </div>
                    <StatusPill tone={document.linked_stage_code ? "success" : "muted"}>
                      {stageName(document.linked_stage_code, rules, procedureNodes)}
                    </StatusPill>
                  </div>
                  {document.notes && (
                    <div className="mt-2 whitespace-pre-wrap text-xs leading-5 text-muted-foreground">
                      {document.notes}
                    </div>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="font-medium">{label}</span>
      <div className="mt-2">{children}</div>
    </label>
  );
}

function buildDocumentNotes(size: number, description: string) {
  const sizeText = formatFileSize(size);
  const lines = [`文件已复制到本机 files 目录${sizeText ? `（${sizeText}）` : ""}`];
  if (description.trim()) lines.push(description.trim());
  return lines.join("\n");
}

function categoryLabel(value: string | null | undefined) {
  return categories.find(([key]) => key === value)?.[1] ?? "其他";
}

function stageName(
  stageCode: string | null | undefined,
  rules: DeadlineRule[],
  procedureNodes: Array<{ stage_code: string; stage_name: string }>,
) {
  if (!stageCode) return "未绑定节点";
  return (
    procedureNodes.find((node) => node.stage_code === stageCode)?.stage_name ??
    rules.find((rule) => rule.linked_stage_code === stageCode || rule.stage_code === stageCode)
      ?.stage_name ??
    stageCode
  );
}

function stageGroupLabel(value: string) {
  const map: Record<string, string> = {
    investigation: "侦查阶段",
    review_prosecution: "审查起诉阶段",
    trial: "一审阶段",
    second_instance: "二审阶段",
    execution: "执行阶段",
  };
  return map[value] ?? value;
}
