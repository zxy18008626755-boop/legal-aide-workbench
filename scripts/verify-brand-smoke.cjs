const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function main() {
  const root = path.resolve(__dirname, "..");
  const brandPath = path.join(root, "src", "shared", "brand.ts");
  const userDataPathModulePath = path.join(root, "src", "main", "user-data-path.ts");

  assert(fs.existsSync(brandPath), "缺少统一品牌配置：src/shared/brand.ts");
  assert(
    fs.existsSync(userDataPathModulePath),
    "缺少稳定用户数据目录配置：src/main/user-data-path.ts",
  );

  const { BRAND } = await import(`${pathToFileURL(brandPath).href}?v=${Date.now()}`);
  const { STABLE_USER_DATA_DIR_NAME, resolveStableUserDataPath } = await import(
    `${pathToFileURL(userDataPathModulePath).href}?v=${Date.now()}`
  );

  assert(BRAND?.name === "归序", "产品名称应为“归序”");
  assert(BRAND?.subtitle === "本地法律事务工作台", "产品副标题不正确");
  assert(BRAND?.windowTitle === "归序｜本地法律事务工作台", "窗口标题不正确");
  assert(BRAND?.backupDisplayName === "归序完整备份", "备份显示名称不正确");

  const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  assert(
    packageJson.name === "legal-aide-workbench-local",
    "为保证升级兼容，内部包名 legal-aide-workbench-local 不能改",
  );
  assert(
    STABLE_USER_DATA_DIR_NAME === packageJson.name,
    "Stable user data directory must keep using the internal package name.",
  );
  const appDataRoot = path.join("test-root", "AppData", "Roaming");
  assert(
    resolveStableUserDataPath(appDataRoot) === path.join(appDataRoot, packageJson.name),
    "Stable user data path resolution is incorrect.",
  );

  const mainSource = fs.readFileSync(path.join(root, "src", "main", "main.ts"), "utf8");
  assert(
    mainSource.includes("legal-aide.sqlite"),
    "为保证原有数据可继续使用，数据库文件名 legal-aide.sqlite 不能改",
  );

  const apiSource = fs.readFileSync(path.join(root, "src", "main", "api-server.ts"), "utf8");
  assert(
    apiSource.includes("x-legal-aide-api-token"),
    "为保证接口兼容，x-legal-aide-api-token 不能改",
  );

  verifyBrandAssets(root);
  verifyVisibleBrandSources(root);
  verifyDesktopBrandSources(root);

  console.log("Brand contract, assets, UI and desktop integration smoke passed.");
}

function verifyBrandAssets(root) {
  const asset = (name) => path.join(root, "resources", "brand", "current", name);
  const svgPath = asset("icon.svg");
  const pngPath = asset("icon.png");
  const icoPath = asset("icon.ico");

  for (const filePath of [svgPath, pngPath, icoPath]) {
    assert(fs.existsSync(filePath), `缺少品牌图标：${path.relative(root, filePath)}`);
  }

  const svg = fs.readFileSync(svgPath, "utf8");
  assert(svg.includes('viewBox="0 0 256 256"'), "SVG 图标尺寸不正确");
  assert(svg.includes("#a33b31") && svg.includes("#f3eee6"), "SVG 图标颜色不正确");

  const png = fs.readFileSync(pngPath);
  assert(
    png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    "PNG 图标格式不正确",
  );
  assert(png.readUInt32BE(16) === 512 && png.readUInt32BE(20) === 512, "PNG 图标应为 512×512");

  const ico = fs.readFileSync(icoPath);
  assert(ico.readUInt16LE(0) === 0 && ico.readUInt16LE(2) === 1, "ICO 图标格式不正确");
  assert(ico.readUInt16LE(4) >= 1, "ICO 图标中没有可用图像");
  const imageSize = ico.readUInt32LE(14);
  const imageOffset = ico.readUInt32LE(18);
  assert(imageSize > 1000 && imageOffset + imageSize <= ico.length, "ICO 图标内容不完整");
}

function verifyVisibleBrandSources(root) {
  const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
  const identityPath = path.join(root, "src", "components", "brand-identity.tsx");
  assert(fs.existsSync(identityPath), "缺少统一品牌组件：src/components/brand-identity.tsx");

  const identity = fs.readFileSync(identityPath, "utf8");
  assert(identity.includes("data-brand-identity"), "品牌组件缺少稳定的界面检查标记");
  assert(identity.includes("BRAND.name"), "品牌组件没有使用统一品牌配置");
  assert(
    identity.includes("resources/brand/current/icon.svg?url"),
    "品牌组件没有使用可替换的 current 图标入口",
  );

  const sidebar = read("src/components/app-sidebar.tsx");
  const pageBits = read("src/components/page-bits.tsx");
  const layout = read("src/routes/_authenticated.tsx");
  const renderer = read("src/renderer/main.tsx");
  const html = read("index.html");

  assert(sidebar.includes("<BrandIdentity"), "侧栏尚未接入统一品牌组件");
  assert(pageBits.includes("<BrandIdentity"), "页面标题尚未接入统一品牌组件");
  assert(
    layout.includes("BRAND.name") && layout.includes("BRAND.subtitle"),
    "顶部说明尚未接入统一品牌配置",
  );
  assert(
    renderer.includes("document.title = BRAND.windowTitle"),
    "网页窗口标题尚未接入统一品牌配置",
  );
  assert(/<title>\s*<\/title>/.test(html), "index.html 中不应保留写死的旧窗口标题");

  for (const [relative, source] of [
    ["src/components/app-sidebar.tsx", sidebar],
    ["src/components/page-bits.tsx", pageBits],
    ["src/routes/_authenticated.tsx", layout],
    ["index.html", html],
  ]) {
    assert(!source.includes("本地法律工作台"), `${relative} 中仍有旧产品名称`);
    assert(!source.includes("律师综合工作台账系统"), `${relative} 中仍有旧窗口名称`);
  }
}

function verifyDesktopBrandSources(root) {
  const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
  const main = read("src/main/main.ts");
  const backup = read("src/main/backup-service.ts");

  assert(main.includes('import { BRAND } from "@/shared/brand"'), "桌面程序尚未接入统一品牌配置");
  assert(
    main.includes('resolveStableUserDataPath(app.getPath("appData"))'),
    "Electron must resolve userData from the stable internal directory.",
  );
  const setUserDataIndex = main.indexOf('app.setPath("userData"');
  const setNameIndex = main.indexOf("app.setName(BRAND.name)");
  assert(setUserDataIndex >= 0, "Electron has not pinned the compatible userData directory.");
  assert(
    setUserDataIndex < setNameIndex,
    "Electron must pin userData before setting the visible brand name.",
  );
  assert(main.includes("app.setName(BRAND.name)"), "桌面程序名称尚未设置为统一品牌名称");
  assert(main.includes("title: BRAND.windowTitle"), "桌面窗口标题尚未使用统一品牌标题");
  assert(
    main.includes('"resources", "brand", "current", "icon.png"') &&
      main.includes('"brand", "current", "icon.png"'),
    "桌面窗口图标尚未使用可替换的 current 图标入口",
  );
  assert(backup.includes('import { BRAND } from "@/shared/brand"'), "完整备份尚未接入统一品牌配置");
  assert(backup.includes("BRAND.backupDisplayName"), "完整备份名称尚未使用统一品牌配置");
  assert(!backup.includes("法律工作台完整备份"), "完整备份中仍有旧品牌名称");
  assert(
    main.includes("legal-aide.sqlite") && backup.includes("legal-aide.sqlite"),
    "数据库文件名不能改",
  );

  const packageJson = JSON.parse(read("package.json"));
  const uiSmoke = read("scripts/verify-ui-smoke.cjs");
  assert(
    packageJson.scripts?.["verify:brand-ui-smoke"] ===
      "node scripts/verify-ui-smoke.cjs --brand-only",
    "缺少真实界面品牌检查命令",
  );
  assert(uiSmoke.includes('process.argv.includes("--brand-only")'), "真实界面检查尚未支持品牌模式");
  assert(uiSmoke.includes("assertBrandIdentity"), "真实界面检查尚未验证品牌名称和图标");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
