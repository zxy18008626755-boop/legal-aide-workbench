const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function namedElectronImports(source) {
  const imports = new Set();
  const pattern = /import\s*\{([^}]*)\}\s*from\s*["']electron["']/g;
  for (const match of source.matchAll(pattern)) {
    for (const specifier of match[1].split(",")) {
      const importedName = specifier
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .trim()
        .replace(/^type\s+/, "")
        .split(/\s+as\s+/)[0]
        .trim();
      if (importedName) imports.add(importedName);
    }
  }
  return imports;
}

function extractBalancedBlock(source, openingBraceIndex) {
  assert(source[openingBraceIndex] === "{", "Expected a block opening brace.");
  let depth = 0;
  let quote = null;
  let escaped = false;
  let lineComment = false;
  let blockComment = false;

  for (let index = openingBraceIndex; index < source.length; index += 1) {
    const character = source[index];
    const nextCharacter = source[index + 1];

    if (lineComment) {
      if (character === "\n") lineComment = false;
      continue;
    }
    if (blockComment) {
      if (character === "*" && nextCharacter === "/") {
        blockComment = false;
        index += 1;
      }
      continue;
    }
    if (quote) {
      if (quote === "`" && character === "\\" && nextCharacter === "`") {
        quote = null;
        index += 1;
      } else if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === quote) {
        quote = null;
      }
      continue;
    }
    if (character === "/" && nextCharacter === "/") {
      lineComment = true;
      index += 1;
      continue;
    }
    if (character === "/" && nextCharacter === "*") {
      blockComment = true;
      index += 1;
      continue;
    }
    if (character === "\\" && nextCharacter === "`") {
      quote = "`";
      index += 1;
      continue;
    }
    if (character === "'" || character === '"' || character === "`") {
      quote = character;
      continue;
    }
    if (character === "{") {
      depth += 1;
    } else if (character === "}") {
      depth -= 1;
      if (depth === 0) {
        return {
          start: openingBraceIndex,
          end: index,
          text: source.slice(openingBraceIndex, index + 1),
        };
      }
    }
  }

  throw new Error("Unterminated block while checking Electron UI smoke.");
}

function assertPlatformScopedMenuVisibilityChecks(uiSmoke) {
  const helperSignature = "async function assertHiddenMenuAndEditingShortcuts";
  const helperIndex = uiSmoke.indexOf(helperSignature);
  assert(helperIndex !== -1, "Electron UI smoke helper for hidden-menu shortcuts is missing.");
  const helperOpeningBrace = uiSmoke.indexOf("{", helperIndex);
  const helper = extractBalancedBlock(uiSmoke, helperOpeningBrace);
  const rolesIndex = helper.text.indexOf("const roles = collectMenuRoles");
  assert(
    rolesIndex !== -1,
    "Electron UI smoke must collect editing roles after menu visibility checks.",
  );

  const platformGuard =
    /if\s*\(\s*process\.platform\s*===\s*["']win32["']\s*\|\|\s*process\.platform\s*===\s*["']linux["']\s*\)/.exec(
      helper.text,
    );
  assert(platformGuard, "Electron UI smoke must define a Windows/Linux menu-visibility guard.");
  const guardOpeningBrace = helper.text.indexOf("{", platformGuard.index + platformGuard[0].length);
  const guard = extractBalancedBlock(helper.text, guardOpeningBrace);
  assert(
    guard.text.includes("window.autoHideMenuBar"),
    "Electron UI smoke must check autoHideMenuBar inside the Windows/Linux guard.",
  );
  assert(
    guard.text.includes("window.isMenuBarVisible()"),
    "Electron UI smoke must check initial menu visibility inside the Windows/Linux guard.",
  );

  const visibilityReference = /window\.(?:autoHideMenuBar|isMenuBarVisible)\b/g;
  for (const match of helper.text.slice(0, rolesIndex).matchAll(visibilityReference)) {
    assert(
      match.index >= guard.start && match.index <= guard.end,
      "Electron UI smoke must not check menu visibility outside the Windows/Linux guard before role collection.",
    );
  }
}

async function main() {
  const root = path.resolve(__dirname, "..");
  const navigationPath = path.join(root, "src", "components", "app-navigation.ts");
  const navigation = await import(`${pathToFileURL(navigationPath).href}?v=${Date.now()}`);
  const primary = navigation.primaryNavItems;

  assert(Array.isArray(primary), "primaryNavItems is missing.");
  assert(
    primary.map((item) => item.title).join(",") === "今日,案件,任务,知识,财务",
    "Compact rail domains or order changed.",
  );
  assert(navigation.isPrimaryNavActive("/", primary[0]), "Today must own the home route.");
  assert(
    navigation.isPrimaryNavActive("/case-files", primary[1]),
    "Case files must belong to 案件.",
  );
  assert(navigation.isPrimaryNavActive("/deadlines", primary[2]), "Deadlines must belong to 任务.");
  assert(navigation.isPrimaryNavActive("/documents", primary[3]), "Documents must belong to 知识.");
  assert(navigation.isPrimaryNavActive("/expenses", primary[4]), "Expenses must belong to 财务.");

  const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
  const layout = read("src/routes/_authenticated.tsx");
  const sidebar = read("src/components/app-sidebar.tsx");
  const styles = read("src/styles.css");
  const mainProcess = read("src/main/main.ts");
  const uiSmoke = read("scripts/verify-ui-smoke.cjs");

  assert(
    layout.includes('data-app-shell="compact"'),
    "Authenticated layout lacks compact shell marker.",
  );
  assert(layout.includes("defaultOpen={false}"), "Desktop navigation must start collapsed.");
  assert(layout.includes('"--sidebar-width-icon": "4.5rem"'), "Compact rail must be 72px.");
  assert(layout.includes("data-app-utility-bar"), "Utility bar marker is missing.");
  assert(!layout.includes("BRAND.subtitle"), "Utility bar still repeats the product subtitle.");
  assert(
    !layout.includes("data-app-header-meta"),
    "Legacy storage chips remain in the utility bar.",
  );
  assert(sidebar.includes("primaryNavItems"), "Sidebar does not render the five compact domains.");
  assert(sidebar.includes("data-app-rail"), "Compact rail marker is missing.");
  assert(
    sidebar.includes("group-data-[collapsible=icon]:hidden"),
    "Expanded navigation fallback is missing.",
  );
  assert(styles.includes("--dossier-paper"), "Warm dossier tokens are missing.");
  assert(styles.includes("--seal-red"), "Seal-red token is missing.");
  const mainProcessElectronImports = namedElectronImports(mainProcess);
  assert(mainProcessElectronImports.has("app"), "Main process must import Electron app.");
  assert(
    mainProcessElectronImports.has("BrowserWindow"),
    "Main process must import Electron BrowserWindow.",
  );
  assert(
    mainProcessElectronImports.has("shell"),
    "Main process must retain its Electron shell import.",
  );
  assert(
    !mainProcess.includes("Menu.setApplicationMenu(null);"),
    "Main process still removes Electron's standard application menu.",
  );
  assert(
    mainProcess.includes("autoHideMenuBar: true,"),
    "Desktop menu bar is not configured to hide automatically.",
  );
  assert(
    /await assertBrandIdentity\(window\);\s*await assertHiddenMenuAndEditingShortcuts\(window\);\s*if \(brandOnly\)/.test(
      uiSmoke,
    ),
    "Electron UI smoke must invoke the hidden-menu editing-shortcut assertion after renderer readiness and before early-return smoke modes.",
  );
  const uiSmokeElectronImports = namedElectronImports(uiSmoke);
  assert(uiSmokeElectronImports.has("Menu"), "Electron UI smoke must import Electron Menu.");
  assert(
    uiSmokeElectronImports.has("MenuItem"),
    "Electron UI smoke must import Electron MenuItem.",
  );
  assertPlatformScopedMenuVisibilityChecks(uiSmoke);

  const fullRouteCount = navigation.navGroups.flatMap((group) => group.items).length;
  assert(fullRouteCount >= 19, "Expanded navigation lost existing routes.");
  console.log("Compact interface shell contract passed.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
