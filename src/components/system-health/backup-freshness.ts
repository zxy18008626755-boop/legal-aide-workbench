const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

export function getBackupFreshness(
  createdAt: string,
  now = new Date(),
):
  | { tone: "success"; label: "备份状态正常" }
  | { tone: "warning"; label: "建议近期重新备份" }
  | { tone: "danger"; label: "较长时间未备份" } {
  const elapsedDays = Math.max(
    0,
    Math.floor((now.getTime() - new Date(createdAt).getTime()) / DAY_IN_MILLISECONDS),
  );

  if (elapsedDays <= 7) return { tone: "success", label: "备份状态正常" };
  if (elapsedDays <= 30) return { tone: "warning", label: "建议近期重新备份" };
  return { tone: "danger", label: "较长时间未备份" };
}
